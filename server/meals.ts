/*
===============================================================================
 Family Chalk Planner | Server | meals.ts
===============================================================================
 Version:   1.2.8
 Author:    Joshua D. Miller, Colby Way, Claude
 Created:   2026-11-06
 Updated:   2026-11-24

 Purpose:
     The meal plan: meals for the week, each on a day of the week or on
     none, ticked off as you go. Saved in the meals table, one meal at a
     time (/api/meals/item); the whole list can still be sent at once (the
     old board's editor). Meals by day of the week: from Colby Way's
     board.

 Routes:
     GET    /api/meals
     POST   /api/meals
     POST   /api/meals/item
     POST   /api/meals/item/delete

 Used by:
     server/main.ts
===============================================================================
 CHANGELOG
===============================================================================
 Version   Date         Author    Description
 -------   ----------   -------   --------------------------------------------
 0.13.0    2026-11-07   joshua    Art, stamps, each month's options, board
                        claude    style, meals and jars in their own
                        colby     TypeScript modules.

                                  Database migrations; chores, meals and jars
                                  in their own tables.

 1.2.8    2026-11-24   joshua    A meal far longer than 60 characters isn't
                        claude    read for a [day] (keeps the pattern quick).
===============================================================================
*/

import crypto from 'node:crypto';
import type { Express } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import type { Meal, MealDay, MealLabelStyle, MealSlot, Meals } from '../shared/lists.ts';
import type { BoardEvent } from './calendar/ical.ts';
import { addDays } from './dates.ts';

// ::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::: //
// -------------------------------- //
// | Checking what a screen sends | //
// -------------------------------- //
const DAYS: MealDay[] = ['', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY_BY_DOW: MealDay[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export const DEFAULT_MEAL_SLOTS: MealSlot[] = ['dinner'];
export const MEAL_SLOT_TIMES: Record<MealSlot, string> = {
  breakfast: '08:00',
  brunch: '11:00',
  lunch: '12:00',
  dinner: '17:00'
};
const VALID_SLOTS: MealSlot[] = ['breakfast', 'brunch', 'lunch', 'dinner'];
const MAX = 21;
const isId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]{1,16}$/.test(v);
const newId = () => 'm' + crypto.randomBytes(5).toString('hex');
const DONE_KEY = 'meals_calendar_done';

export function parseMealSlots(raw?: string | null): MealSlot[] {
  const parts = String(raw || '')
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter((s): s is MealSlot => (VALID_SLOTS as string[]).includes(s));
  const unique = [...new Set(parts)];
  return unique.length ? unique : [...DEFAULT_MEAL_SLOTS];
}

// Map an event start time ("HH:MM") into one of the configured meal slots.
// Ranges: 06:00–10:59 breakfast, 11:00–14:59 lunch (brunch at 11:00–11:59 if
// enabled), 15:00–20:59 dinner. All-day or out-of-range -> last/primary slot.
export function slotFromTime(hm: string | null | undefined, slots: MealSlot[] = DEFAULT_MEAL_SLOTS): MealSlot {
  const list = slots.length ? slots : DEFAULT_MEAL_SLOTS;
  const fallback = list[list.length - 1];
  if (!hm) return fallback;
  const m = /^(\d{1,2}):(\d{2})$/.exec(hm.trim());
  if (!m) return fallback;
  const mins = Number(m[1]) * 60 + Number(m[2]);
  if (mins >= 6 * 60 && mins < 11 * 60 && list.includes('breakfast')) return 'breakfast';
  if (mins >= 11 * 60 && mins < 12 * 60 && list.includes('brunch')) return 'brunch';
  if (mins >= 11 * 60 && mins < 15 * 60 && list.includes('lunch')) return 'lunch';
  if (mins >= 11 * 60 && mins < 15 * 60 && list.includes('brunch')) return 'brunch';
  if (mins >= 15 * 60 && mins < 21 * 60 && list.includes('dinner')) return 'dinner';
  return fallback;
}

// Extract the first http(s) URL from plain text (display-only; never fetched).
export function extractUrl(text: string | null | undefined): string | undefined {
  if (!text) return undefined;
  const m = /https?:\/\/[^\s<>)"']+/i.exec(text);
  return m ? m[0].replace(/[.,;:]+$/, '') : undefined;
}

function weekBounds(today: string): { start: string; end: string; months: string[] } {
  const [y, m, d] = today.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const start = addDays(today, -dow);
  const end = addDays(start, 6);
  const months = [...new Set([start.slice(0, 7), end.slice(0, 7)])];
  return { start, end, months };
}

function dayOfDate(iso: string): MealDay {
  const [y, m, d] = iso.split('-').map(Number);
  return DAY_BY_DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

// ::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::: //
// ------------ //
// | One meal | //
// ------------ //
// A meal as sent by a screen. "[mon] Tacos" (how Colby's board first kept   //
// the day) still works.                                                     //
function cleanMeal(raw: unknown): Omit<Meal, 'id'> & { id?: string; hasDay: boolean } {
  const it = (raw || {}) as Record<string, unknown>;
  let t = String(it.t || '').trim();
  let day = String(it.day ?? '').toLowerCase() as MealDay;
  let hasDay = it.day !== undefined;
  // a meal is cut to 60 characters below; one far longer than that isn't read for a [day] (keeps this quick)
  const m = t.length <= 200 ? /^\[(sun|mon|tue|wed|thu|fri|sat)\]\s*(.*)$/i.exec(t) : null;
  if (m) {
    if (!day) day = m[1].toLowerCase() as MealDay;
    t = m[2].trim();
    hasDay = true;
  }
  if (!DAYS.includes(day)) day = '';
  return { ...(isId(it.id) ? { id: it.id } : {}), t: t.slice(0, 60), day, done: !!it.done, hasDay };
}

// ::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::: //
// -------------- //
// | The routes | //
// -------------- //
export function setup({
  app,
  db,
  kv,
  broadcast,
  today,
  getEvents,
  addEvent,
  deleteEvent,
  calendarName,
  mealSlots,
  labelStyle
}: {
  app: Express;
  db: DatabaseSync;
  kv?: { get: (k: string) => string | null; set: (k: string, v: string) => void };
  broadcast: (event: string, data: unknown) => void;
  today?: () => string;
  getEvents?: (ym: string) => Promise<BoardEvent[]>;
  addEvent?: (ev: { title: string; date: string; allDay: boolean; time: string; minutes: number }, calName: string) => Promise<unknown>;
  deleteEvent?: (uid: string, rid: string | null, calName: string) => Promise<unknown>;
  calendarName?: () => string;
  mealSlots?: () => MealSlot[];
  labelStyle?: () => MealLabelStyle;
}) {
  const q = {
    all: db.prepare('SELECT id, title, day, done FROM meals ORDER BY sort, rowid'),
    count: db.prepare('SELECT COUNT(*) AS n FROM meals'),
    put: db.prepare(
      `INSERT INTO meals (id, title, day, done, sort) VALUES (?, ?, ?, ?, COALESCE((SELECT MAX(sort) + 1 FROM meals), 0))
       ON CONFLICT(id) DO UPDATE SET title = excluded.title, day = excluded.day, done = excluded.done`
    ),
    del: db.prepare('DELETE FROM meals WHERE id = ?')
  };
  let updated = Date.now();
  const slotsOf = (): MealSlot[] => (mealSlots ? mealSlots() : [...DEFAULT_MEAL_SLOTS]);
  const styleOf = (): MealLabelStyle => {
    const s = labelStyle?.();
    return s === 'icon' || s === 'none' ? s : 'text';
  };
  const slotRank = (s?: MealSlot) => {
    const idx = s ? VALID_SLOTS.indexOf(s) : VALID_SLOTS.length;
    return idx >= 0 ? idx : VALID_SLOTS.length;
  };
  const doneMap = (): Record<string, boolean> => {
    if (!kv) return {};
    try {
      const parsed = JSON.parse(kv.get(DONE_KEY) || '{}');
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  };
  const list = (): Meals => ({
    items: (q.all.all() as { id: string; title: string; day: MealDay; done: number }[]).map(r => ({
      id: r.id,
      t: r.title,
      day: r.day,
      done: !!r.done,
      source: 'local'
    })),
    updated,
    mode: 'local',
    slots: slotsOf(),
    labelStyle: styleOf()
  });
  const calendarList = async (calName: string, opts?: { week?: string; upcoming?: boolean }): Promise<Meals> => {
    const slots = slotsOf();
    if (!getEvents || !today) return { ...list(), mode: 'calendar', calendarName: calName, slots };
    const nowDay = today();
    let start: string;
    let end: string;
    let months: string[];
    if (opts?.upcoming) {
      start = nowDay;
      end = addDays(nowDay, 6);
      months = [...new Set([start.slice(0, 7), end.slice(0, 7)])];
    } else {
      const base = opts?.week && /^\d{4}-\d{2}-\d{2}$/.test(opts.week) ? opts.week : nowDay;
      const wb = weekBounds(base);
      start = wb.start;
      end = wb.end;
      months = wb.months;
    }
    const fetched = (await Promise.all(months.map(ym => getEvents(ym)))).flat();
    const want = calName.trim().toLowerCase();
    const done = doneMap();
    const items: Meal[] = fetched
      .filter(ev => {
        if (ev.start > end || ev.end < start) return false;
        if (want === 'main') return !ev.cal;
        return (ev.cal || '').trim().toLowerCase() === want;
      })
      .map(ev => {
        const eventKey = ev.ref?.href || ev.title;
        const dateKey = `${eventKey}:${ev.start}`;
        const url = extractUrl((ev as BoardEvent & { url?: string; description?: string }).url || (ev as BoardEvent & { description?: string }).description);
        const desc = (ev as BoardEvent & { description?: string }).description;
        return {
          id: dateKey,
          t: ev.title.slice(0, 80),
          day: dayOfDate(ev.start),
          date: ev.start,
          uid: ev.ref?.etag || ev.ref?.href || undefined,
          rid: ev.ref?.rid || null,
          done: !!done[dateKey],
          slot: slotFromTime(ev.hm, slots),
          ...(url ? { url } : {}),
          ...(desc ? { notes: desc.slice(0, 500) } : {}),
          source: 'calendar' as const
        } as Meal;
      })
      .sort((a, b) => {
        const ad = (a as Meal & { date?: string }).date || '';
        const bd = (b as Meal & { date?: string }).date || '';
        if (ad !== bd) return ad.localeCompare(bd);
        const sa = slotRank(a.slot);
        const sb = slotRank(b.slot);
        if (sa !== sb) return sa - sb;
        return a.t.localeCompare(b.t);
      });
    return {
      items,
      updated,
      mode: 'calendar',
      slots,
      labelStyle: styleOf(),
      calendarName: calName,
      weekStart: start,
      weekEnd: end
    } as Meals;
  };
  const changed = () => {
    updated = Date.now();
    const meals = list();
    broadcast('meals', meals);
    return meals;
  };

  app.get('/api/meals', async (req, res) => {
    const calName = (calendarName?.() || '').trim();
    if (calName && getEvents && today) {
      try {
        const upcoming = req.query.upcoming === '1';
        const week = typeof req.query.week === 'string' ? req.query.week : undefined;
        return res.json(await calendarList(calName, { upcoming, week }));
      } catch (e) {
        return res.status(502).json({ error: 'Calendar didn’t answer: ' + (e as Error).message });
      }
    }
    res.json(list());
  });

  // -------------------------------------- //
  // | Adding a meal to the meal calendar | //
  // -------------------------------------- //
  app.post('/api/meals/calendar-add', async (req, res) => {
    const calName = (calendarName?.() || '').trim();
    if (!calName || !addEvent || !today) return res.status(400).json({ error: 'No meals calendar configured' });
    const raw = (req.body || {}).meal || req.body || {};
    const week = typeof (req.body || {}).week === 'string' ? String((req.body || {}).week) : undefined;
    const title = String(raw.t || '').trim().slice(0, 80);
    if (!title) return res.status(400).json({ error: 'What’s the meal?' });
    const slots = slotsOf();
    const rawSlot = String(raw.slot || '').toLowerCase() as MealSlot;
    const slot: MealSlot = slots.includes(rawSlot) ? rawSlot : slots[slots.length - 1];
    const day = String(raw.day || '').toLowerCase() as MealDay;
    const base = week && /^\d{4}-\d{2}-\d{2}$/.test(week) ? week : today();
    const { start } = weekBounds(base);
    const idx = DAY_BY_DOW.indexOf(day);
    const date =
      typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date)
        ? raw.date
        : idx >= 0
          ? addDays(start, idx)
          : base;
    try {
      await addEvent(
        { title, date, allDay: false, time: MEAL_SLOT_TIMES[slot], minutes: 60 },
        calName
      );
    } catch (e) {
      return res.status(502).json({ error: 'Calendar didn’t take it: ' + (e as Error).message });
    }
    updated = Date.now();
    const meals = await calendarList(calName, { week: start });
    broadcast('meals', { ...meals, at: updated });
    res.json(meals);
  });

  // ------------------------------------------ //
  // | Removing a meal from the meal calendar | //
  // ------------------------------------------ //
  app.post('/api/meals/calendar-delete', async (req, res) => {
    const calName = (calendarName?.() || '').trim();
    if (!calName || !deleteEvent || !today) return res.status(400).json({ error: 'No meals calendar configured' });
    const { uid, rid, week } = (req.body || {}) as { uid?: unknown; rid?: unknown; week?: unknown };
    if (typeof uid !== 'string' || !uid) return res.status(400).json({ error: 'Missing event id' });
    try {
      await deleteEvent(uid, typeof rid === 'string' ? rid : null, calName);
    } catch (e) {
      return res.status(502).json({ error: 'Calendar didn’t delete it: ' + (e as Error).message });
    }
    updated = Date.now();
    const w = typeof week === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(week) ? week : undefined;
    const meals = await calendarList(calName, { week: w });
    broadcast('meals', { ...meals, at: updated });
    res.json(meals);
  });

  // ----------------------------------------- //
  // | Checking off a calendar-backed meal | //
  // ----------------------------------------- //
  app.post('/api/meals/calendar-check', async (req, res) => {
    const { id, done } = (req.body || {}) as { id?: unknown; done?: unknown };
    if (typeof id !== 'string' || !id || id.length > 300) return res.status(400).json({ error: 'Bad meal id' });
    if (kv) {
      const map = doneMap();
      if (done) map[id] = true;
      else delete map[id];
      kv.set(DONE_KEY, JSON.stringify(map));
    }
    updated = Date.now();
    const calName = (calendarName?.() || '').trim();
    const meals = calName && getEvents && today ? await calendarList(calName) : list();
    broadcast('meals', meals);
    res.json(meals);
  });

  // ------------------ //
  // | The whole list | //
  // ------------------ //
  // The whole list (the old board): meals sent without a day keep the day   //
  // they had                                                                //
  app.post('/api/meals', (req, res) => {
    const sent = (req.body || {}).items;
    if (!Array.isArray(sent)) return res.status(400).json({ error: 'bad list' });
    const before = list().items;
    const items = sent
      .slice(0, MAX)
      .map(cleanMeal)
      .filter(m => m.t);
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec('DELETE FROM meals');
      const add = db.prepare('INSERT INTO meals (id, title, day, done, sort) VALUES (?, ?, ?, ?, ?)');
      const used = new Set<string>();
      items.forEach((m, i) => {
        const old = (m.id && before.find(b => b.id === m.id)) || before.find(b => b.t === m.t && !used.has(b.id));
        let id = m.id || old?.id || newId();
        if (used.has(id)) id = newId();
        used.add(id);
        add.run(id, m.t, m.hasDay ? m.day : old?.day || '', m.done ? 1 : 0, i);
      });
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    res.json(changed());
  });

  // ---------------------- //
  // | One meal at a time | //
  // ---------------------- //
  // One meal, added or changed                                              //
  app.post('/api/meals/item', (req, res) => {
    const m = cleanMeal((req.body || {}).meal);
    if (!m.t) return res.status(400).json({ error: 'What’s the meal?' });
    const exists = m.id && list().items.some(x => x.id === m.id);
    if (!exists && (q.count.get() as { n: number }).n >= MAX)
      return res.status(400).json({ error: `The plan holds ${MAX} meals - tick some off first` });
    q.put.run(m.id || newId(), m.t, m.day, m.done ? 1 : 0);
    res.json(changed());
  });
  app.post('/api/meals/item/delete', (req, res) => {
    const id = (req.body || {}).id;
    if (isId(id)) q.del.run(id);
    res.json(changed());
  });
}

// ::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::: //
