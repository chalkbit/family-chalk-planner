/*
===============================================================================
 Family Chalk Planner | Screens | Pages | Meals.tsx
===============================================================================
 Version:   1.2.0
 Author:    Joshua D. Miller, Colby Way, Claude
 Created:   2026-11-07
 Updated:   2026-11-21

 Purpose:
     The meal plan, by day of the week (from Colby Way's board), plus
     meals not on a day yet. Tap a meal to tick it off; ✎ to change it.
     Each meal is saved on its own.

 Used by:
     web/src/App.tsx
===============================================================================
 CHANGELOG
===============================================================================
 Version   Date         Author    Description
 -------   ----------   -------   --------------------------------------------
 0.13.0    2026-11-07   joshua    The new screens (React + TypeScript): meal
                        colby     plan, reminders, timers, pantry, jars and
                        claude    chores.

 1.2.0    2026-11-21   joshua    "Discard your changes?" when it's closed
                        claude    with changes.
===============================================================================
*/

import { useState } from 'react';
import type { Meal, MealDay, Meals as MealsData } from '../../../shared/lists.ts';
import { post } from '../lib/api.ts';
import { useLive } from '../lib/live.ts';
import { DAY_KEYS, DAY_NAMES, dowOf, useToday, weekOrder } from '../lib/today.ts';
import { RANK } from '../lib/who.ts';
import type { Who } from '../lib/who.ts';
import { Btn, Field, Pick } from '../ui/bits.tsx';
import { Page } from '../ui/Page.tsx';
import { Sheet, useChanged } from '../ui/Sheet.tsx';
import './lists.css';

// ::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::: //
// ------------------ //
// | The meals page | //
// ------------------ //
export function Meals({ who }: { who: Who | null }) {
  const live = useLive<MealsData>('api/meals', ['meals']);
  const today = useToday().data;
  const [edit, setEdit] = useState<Partial<Meal> | null>(null);
  const [err, setErr] = useState('');
  const can = (who?.rank || 0) >= RANK.family;
  const items = live.data?.items || [];
  const isCal = live.data?.mode === 'calendar';
  const slots = live.data?.slots || ['dinner'];
  const labelStyle = live.data?.labelStyle || 'text';
  const SLOT_ICONS: Record<string, string> = {
    breakfast: '🍳',
    brunch: '🥞',
    lunch: '🥪',
    dinner: '🍽️'
  };
  const renderSlotLabel = (slot?: Meal['slot']) => {
    if (!slot || labelStyle === 'none') return null;
    if (labelStyle === 'icon') {
      return (
        <span aria-label={slot} title={slot} style={{ marginRight: 6 }}>
          {SLOT_ICONS[slot] || '🍽️'}
        </span>
      );
    }
    return (
      <small style={{ opacity: 0.7, marginRight: 6, textTransform: 'capitalize' }}>
        {slot}
      </small>
    );
  };
  const todayKey = today ? DAY_KEYS[dowOf(today.today)] : '';
  const days: MealDay[] = [...weekOrder(today?.weekStart || 0).map(i => DAY_KEYS[i]), ''];

  async function save(m: Partial<Meal>) {
    setErr('');
    try {
      const endpoint = isCal && !m.id ? 'api/meals/calendar-add' : 'api/meals/item';
      live.set(await post<MealsData>(endpoint, { meal: m }));
      setEdit(null);
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  async function toggleCheck(m: Meal) {
    setErr('');
    try {
      if (isCal || m.source === 'calendar') {
        live.set(await post<MealsData>('api/meals/calendar-check', { id: m.id, done: !m.done }));
      } else {
        await save({ ...m, done: !m.done });
      }
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  async function remove(id: string) {
    live.set(await post<MealsData>('api/meals/item/delete', { id }));
    setEdit(null);
  }

  return (
    <Page
      id="meals"
      title={isCal && live.data?.calendarName ? `Meal plan · ${live.data.calendarName}` : 'Meal plan'}
      who={who}
      tools={
        can &&
        live.data && (
          <Btn
            kind="go"
            onClick={() =>
              setEdit({
                t: '',
                day: todayKey as MealDay,
                slot: slots[slots.length - 1],
                done: false
              })
            }
          >
            + Meal
          </Btn>
        )
      }
    >
      <div className="err">{!edit && err}</div>
      {live.data && !items.length && (
        <div className="empty">
          {isCal
            ? `No meals on ${live.data.calendarName || 'the meal calendar'} this week.`
            : `Nothing planned yet${can ? ' — tap + Meal.' : '.'}`}
        </div>
      )}
      <div className="daygrid">
        {days.map(day => {
          const list = items.filter(m => m.day === day);
          if (!list.length && (day === '' || !can)) return null;
          const name = day ? DAY_NAMES[DAY_KEYS.indexOf(day)] : 'Any day';
          return (
            <section key={day || 'none'} className={'section day' + (day === todayKey ? ' today' : '')}>
              <h3>
                {name}
                {day === todayKey && <small>today</small>}
              </h3>
              {list.map(m => (
                <div className="lrow" key={m.id}>
                  <button
                    type="button"
                    className={'check' + (m.done ? ' done' : '')}
                    aria-pressed={m.done}
                    disabled={!can}
                    onClick={() => toggleCheck(m)}
                  >
                    <span className="box" aria-hidden="true">
                      {m.done ? '✓' : ''}
                    </span>
                    <span className="t">
                      {renderSlotLabel(m.slot)}
                      {m.t}
                    </span>
                  </button>
                  {m.url && (
                    <a
                      href={m.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn round"
                      aria-label={`Recipe for ${m.t}`}
                      title="Open recipe"
                    >
                      ↗
                    </a>
                  )}
                  {can && !isCal && (
                    <Btn kind="round" aria-label={`Change ${m.t}`} onClick={() => setEdit(m)}>
                      ✎
                    </Btn>
                  )}
                </div>
              ))}
              {can && live.data && day !== '' && (
                <button
                  type="button"
                  className="add"
                  onClick={() => setEdit({ t: '', day, slot: slots[slots.length - 1], done: false })}
                >
                  + Plan {name}
                </button>
              )}
            </section>
          );
        })}
      </div>
      {edit && (
        <MealSheet
          meal={edit}
          days={isCal ? days.filter(Boolean) : days}
          slots={isCal ? slots : undefined}
          err={err}
          onClose={() => {
            setEdit(null);
            setErr('');
          }}
          onSave={save}
          onDelete={edit.id && !isCal ? () => remove(edit.id!) : undefined}
        />
      )}
    </Page>
  );
}

// ::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::: //
// ----------------------------- //
// | Adding or changing a meal | //
// ----------------------------- //
function MealSheet({
  meal,
  days,
  slots,
  err,
  onClose,
  onSave,
  onDelete
}: {
  meal: Partial<Meal>;
  days: MealDay[];
  slots?: Meal['slot'][];
  err: string;
  onClose: () => void;
  onSave: (m: Partial<Meal>) => void;
  onDelete?: () => void;
}) {
  const [m, setM] = useState(meal);
  const changed = useChanged(m); // (✕ with changes: "Discard your changes?")
  const SLOT_LABELS: Record<string, string> = {
    breakfast: 'Breakfast (8:00 AM)',
    brunch: 'Brunch (11:00 AM)',
    lunch: 'Lunch (12:00 PM)',
    dinner: 'Dinner (5:00 PM)'
  };
  return (
    <Sheet title={meal.id ? 'Change the meal' : 'Plan a meal'} onClose={onClose} dirty={changed}>
      <form
        onSubmit={e => {
          e.preventDefault();
          onSave(m);
        }}
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        <Field
          label={slots ? 'Meal' : 'What’s for dinner'}
          value={m.t || ''}
          maxLength={60}
          onChange={e => setM({ ...m, t: e.target.value })}
        />
        <Pick label="Day" value={m.day || ''} onChange={e => setM({ ...m, day: e.target.value as MealDay })}>
          {days.map(d => (
            <option key={d} value={d}>
              {d ? DAY_NAMES[DAY_KEYS.indexOf(d)] : 'Any day'}
            </option>
          ))}
        </Pick>
        {slots && slots.length > 0 && (
          <Pick
            label="Meal slot"
            value={m.slot || slots[slots.length - 1] || 'dinner'}
            onChange={e => setM({ ...m, slot: e.target.value as Meal['slot'] })}
          >
            {slots.map(s => (
              <option key={s} value={s}>
                {(s && SLOT_LABELS[s]) || s}
              </option>
            ))}
          </Pick>
        )}
        <div className="err">{err}</div>
        <div className="actions">
          {onDelete && (
            <Btn kind="warn" className="left" onClick={onDelete}>
              Remove
            </Btn>
          )}
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn kind="go" type="submit">
            Save
          </Btn>
        </div>
      </form>
    </Sheet>
  );
}

// ::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::: //
