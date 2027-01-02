/*
===============================================================================
 Family Chalk Planner | Screens | Pages | Reminders.tsx
===============================================================================
 Version:   1.2.0
 Author:    Joshua D. Miller, Colby Way, Claude
 Created:   2026-11-07
 Updated:   2026-11-21

 Purpose:
     Reminders (from Colby Way's board): "always" ones stay until ticked
     off; timed ones pop up on the board screens at their time, every day
     or once. Each is saved on its own.

 Used by:
     web/src/App.tsx
     web/src/board/Alerts.tsx
     web/src/board/Notes.tsx
     web/src/board/Slideshow.tsx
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
                                  The reminders stay in the family's words in
                                  another language.
===============================================================================
*/

import { useState } from 'react';
import type { Reminder, RemindersView } from '../../../shared/lists.ts';
import type { HaTodoView } from '../../../shared/chores.ts';
import { post } from '../lib/api.ts';
import { useLive } from '../lib/live.ts';
import { fmtTime, useToday } from '../lib/today.ts';
import { RANK } from '../lib/who.ts';
import type { Who } from '../lib/who.ts';
import { Btn, Field, Segs } from '../ui/bits.tsx';
import { Page } from '../ui/Page.tsx';
import { Sheet, useChanged } from '../ui/Sheet.tsx';
import './lists.css';

// ::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::: //
// ------------- //
// | Reminders | //
// ------------- //
const blank: Partial<Reminder> = { title: '', mode: 'always', time: '09:00', repeat: 'daily', important: true };
// ticked off for now: an always-on one until unticked, a daily one for today
export const isDone = (r: Reminder, today: string) =>
  r.mode === 'time' && r.repeat === 'daily' ? r.ackDate === today : r.done;

// ::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::: //
// ---------------------- //
// | The reminders page | //
// ---------------------- //
export function Reminders({ who }: { who: Who | null }) {
  const live = useLive<RemindersView>('api/reminders', ['reminders']);
  const haLive = useLive<
    HaTodoView & { remindersList?: string; reminders?: HaTodoView['lists'][number] }
  >('api/chores/ha', ['chores']);
  const remId = haLive.data?.remindersList || '';
  const remList = haLive.data?.reminders || (remId ? haLive.data?.lists.find(l => l.id === remId) : undefined);
  const taskLists = haLive.data?.lists || [];
  const [remErr, setRemErr] = useState('');
  const [taskDraft, setTaskDraft] = useState<Record<string, string>>({});
  const [hiddenTaskLists, setHiddenTaskLists] = useState<Record<string, boolean>>({});
  const [showDoneTasks, setShowDoneTasks] = useState(false);
  const [hideRemCol, setHideRemCol] = useState(false);
  const [hideTasksCol, setHideTasksCol] = useState(false);
  const time24 = !!useToday().data?.time24;
  const [edit, setEdit] = useState<Partial<Reminder> | null>(null);
  const [err, setErr] = useState('');
  const can = (who?.rank || 0) >= RANK.family;
  const v = live.data;
  const items = v?.items || [];
  const groups: [string, Reminder[]][] = [
    ['Until they’re done', items.filter(r => r.mode === 'always')],
    ['At a time', items.filter(r => r.mode === 'time').sort((a, b) => a.time.localeCompare(b.time))]
  ];
  const run = async (p: Promise<RemindersView>) => {
    setErr('');
    try {
      live.set(await p);
      setEdit(null);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  async function addTask(list: string, e: React.FormEvent) {
    e.preventDefault();
    const item = (taskDraft[list] || '').trim();
    if (!item) return;
    setRemErr('');
    try {
      haLive.set(
        await post<HaTodoView & { remindersList?: string; reminders?: HaTodoView['lists'][number] }>(
          'api/chores/ha-add',
          { list, item }
        )
      );
      setTaskDraft(d => ({ ...d, [list]: '' }));
    } catch (err) {
      setRemErr((err as Error).message);
    }
  }
  async function toggleTask(list: string, uid: string, done: boolean) {
    setRemErr('');
    try {
      haLive.set(
        await post<HaTodoView & { remindersList?: string; reminders?: HaTodoView['lists'][number] }>(
          'api/chores/ha-check',
          { list, uid, done }
        )
      );
    } catch (err) {
      setRemErr((err as Error).message);
    }
  }
  const hasTasks = taskLists.length > 0;
  return (
    <Page
      id="reminders"
      title={hasTasks ? 'Reminders & Tasks' : 'Reminders'}
      who={who}
      tools={
        can && (
          <Btn kind="go" onClick={() => setEdit({ ...blank })}>
            + Reminder
          </Btn>
        )
      }
    >
      <div className="err">{!edit && err}</div>
      {hasTasks && (hideRemCol || hideTasksCol) && (
        <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
          {hideRemCol && <Btn onClick={() => setHideRemCol(false)}>Show Reminders</Btn>}
          {hideTasksCol && <Btn onClick={() => setHideTasksCol(false)}>Show Tasks</Btn>}
        </div>
      )}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: hasTasks && !hideRemCol && !hideTasksCol ? 'repeat(auto-fit, minmax(290px, 1fr))' : '1fr',
          gap: 16,
          alignItems: 'start'
        }}
      >
        {!hideRemCol && (
          <div>
            {hasTasks && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <h2 style={{ margin: 0, fontSize: 18 }}>⏰ Reminders</h2>
                {!hideTasksCol && (
                  <Btn kind="round" aria-label="Hide Reminders" onClick={() => setHideRemCol(true)}>
                    Hide
                  </Btn>
                )}
              </div>
            )}
            {v && !items.length && !remList && (
              <div className="empty">No reminders{can ? ' — tap + Reminder.' : '.'}</div>
            )}
            {groups.map(
              ([title, list]) =>
                list.length > 0 && (
                  <section className="section" key={title}>
                    <h3>{title}</h3>
                    {list.map(r => {
                      const done = !!v && isDone(r, v.today);
                      return (
                        <div className="lrow" key={r.id}>
                          <button
                            type="button"
                            className={'check' + (done ? ' done' : '')}
                            aria-pressed={done}
                            disabled={!can}
                            onClick={() => run(post('api/reminders/check', { id: r.id, done: !done }))}
                          >
                            <span className="box" aria-hidden="true">
                              {done ? '✓' : ''}
                            </span>
                            <span className="t">
                              {r.important && <span aria-label="important">❗ </span>}
                              <span translate="no">{r.title}</span>
                              {r.mode === 'time' && (
                                <span className="meta">
                                  {fmtTime(r.time, time24)} · {r.repeat === 'daily' ? 'every day' : 'once'}
                                </span>
                              )}
                            </span>
                          </button>
                          {can && (
                            <Btn kind="round" aria-label={`Change ${r.title}`} onClick={() => setEdit(r)}>
                              ✎
                            </Btn>
                          )}
                        </div>
                      );
                    })}
                  </section>
                )
            )}
            {remList && (
              <section className="section" style={{ marginTop: 14 }}>
                <h3>
                  🏠 {remList.name}
                  <small>{remList.items.filter(i => !i.done).length} open</small>
                </h3>
                {can && (
                  <form onSubmit={e => addTask(remId, e)} style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                    <input
                      type="text"
                      value={taskDraft[remId] || ''}
                      onChange={e => setTaskDraft(d => ({ ...d, [remId]: e.target.value }))}
                      placeholder="Add reminder…"
                      aria-label="Add reminder"
                      style={{ flex: 1 }}
                    />
                    <Btn kind="go" type="submit">
                      + Add
                    </Btn>
                  </form>
                )}
                <div className="err">{remErr || remList.problem || ''}</div>
                {!remList.items.length && <div className="dim">No reminders yet.</div>}
                {remList.items.map(i => (
                  <div className="lrow" key={i.uid}>
                    <button
                      type="button"
                      className={'check' + (i.done ? ' done' : '')}
                      aria-pressed={i.done}
                      disabled={!can}
                      onClick={() => toggleTask(remId, i.uid, !i.done)}
                    >
                      <span className="box" aria-hidden="true">
                        {i.done ? '✓' : ''}
                      </span>
                      <span className="t">{i.title}</span>
                    </button>
                  </div>
                ))}
              </section>
            )}
          </div>
        )}
        {hasTasks && !hideTasksCol && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>✅ Tasks</h2>
              {!hideRemCol && (
                <Btn kind="round" aria-label="Hide Tasks" onClick={() => setHideTasksCol(true)}>
                  Hide
                </Btn>
              )}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              {taskLists.map(l => {
                const hidden = !!hiddenTaskLists[l.id];
                return (
                  <Btn
                    key={l.id}
                    kind={hidden ? undefined : 'go'}
                    aria-pressed={!hidden}
                    onClick={() => setHiddenTaskLists(h => ({ ...h, [l.id]: !h[l.id] }))}
                  >
                    {l.name}
                  </Btn>
                );
              })}
              <Btn aria-pressed={showDoneTasks} onClick={() => setShowDoneTasks(s => !s)}>
                {showDoneTasks ? 'Hide done' : 'Show done'}
              </Btn>
            </div>
            <div className="err">{remErr}</div>
            {taskLists
              .filter(l => !hiddenTaskLists[l.id])
              .map(l => {
                const visible = l.items.filter(i => showDoneTasks || !i.done);
                return (
                  <section className="section" key={l.id} style={{ marginBottom: 12 }}>
                    <h3>
                      👤 {l.name}
                      <small>{l.items.filter(i => !i.done).length} open</small>
                    </h3>
                    {can && (
                      <form onSubmit={e => addTask(l.id, e)} style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                        <input
                          type="text"
                          value={taskDraft[l.id] || ''}
                          onChange={e => setTaskDraft(d => ({ ...d, [l.id]: e.target.value }))}
                          placeholder={`Add to ${l.name}…`}
                          aria-label={`Add task to ${l.name}`}
                          style={{ flex: 1, minWidth: 0 }}
                        />
                        <Btn kind="go" type="submit">
                          + Add
                        </Btn>
                      </form>
                    )}
                    {l.problem && <div className="err">{l.problem}</div>}
                    {!visible.length && !l.problem && (
                      <div className="dim">{l.items.length ? 'All done!' : 'Nothing on it.'}</div>
                    )}
                    {visible.map(i => (
                      <div className="lrow" key={i.uid}>
                        <button
                          type="button"
                          className={'check' + (i.done ? ' done' : '')}
                          aria-pressed={i.done}
                          disabled={!can}
                          onClick={() => toggleTask(l.id, i.uid, !i.done)}
                        >
                          <span className="box" aria-hidden="true">
                            {i.done ? '✓' : ''}
                          </span>
                          <span className="t">{i.title}</span>
                        </button>
                      </div>
                    ))}
                  </section>
                );
              })}
          </div>
        )}
      </div>
      {edit && (
        <ReminderSheet
          r={edit}
          err={err}
          onClose={() => {
            setEdit(null);
            setErr('');
          }}
          onSave={r => run(post('api/reminders/item', { reminder: r }))}
          onDelete={edit.id ? () => run(post('api/reminders/item/delete', { id: edit.id })) : undefined}
        />
      )}
    </Page>
  );
}

// ::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::::: //
// --------------------------------- //
// | Adding or changing a reminder | //
// --------------------------------- //
function ReminderSheet({
  r: start,
  err,
  onClose,
  onSave,
  onDelete
}: {
  r: Partial<Reminder>;
  err: string;
  onClose: () => void;
  onSave: (r: Partial<Reminder>) => void;
  onDelete?: () => void;
}) {
  const [r, setR] = useState(start);
  const changed = useChanged(r); // (✕ with changes: "Discard your changes?")
  return (
    <Sheet title={start.id ? 'Change the reminder' : 'A new reminder'} onClose={onClose} dirty={changed}>
      <form
        onSubmit={e => {
          e.preventDefault();
          onSave(r);
        }}
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        <Field
          label="Remind us to…"
          value={r.title || ''}
          maxLength={100}
          onChange={e => setR({ ...r, title: e.target.value })}
        />
        <Segs
          label="When"
          value={r.mode || 'always'}
          options={[
            ['always', 'Until it’s done'],
            ['time', 'At a time']
          ]}
          onChange={mode => setR({ ...r, mode })}
        />
        {r.mode === 'time' && (
          <div className="row">
            <Field
              label="Time"
              type="time"
              value={r.time || '09:00'}
              onChange={e => setR({ ...r, time: e.target.value })}
            />
            <div>
              <Segs
                label="How often"
                value={r.repeat || 'daily'}
                options={[
                  ['daily', 'Every day'],
                  ['once', 'Just once']
                ]}
                onChange={repeat => setR({ ...r, repeat })}
              />
            </div>
          </div>
        )}
        <label className="check" style={{ minHeight: 44 }}>
          <input type="checkbox" checked={!!r.important} onChange={e => setR({ ...r, important: e.target.checked })} />
          <span className="t">Important (pops up on the board{r.mode === 'time' ? ' at its time' : ''})</span>
        </label>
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
