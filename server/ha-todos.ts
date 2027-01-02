/*
===============================================================================
 Family Chalk Planner | Server | ha-todos.ts
===============================================================================
 Version:   1.0.0
 Author:    Joshua D. Miller, Claude
 Created:   2026-11-14
 Updated:   2026-11-14

 Purpose:
     The Home Assistant app: the to-do lists picked in ⚙️ Board (Shopping
     List, Local To-do, Google Tasks…) shown on the Chores page under the
     board's own chores, and ticked off from there. Home Assistant keeps
     them: a tick goes straight to it, and what changes in Home Assistant
     shows on the next look (the page asks again every minute).

 Routes:
     GET    /api/chores/ha
     POST   /api/chores/ha-check
     GET    /api/board-settings/ha-todos

 Used by:
     server/main.ts
===============================================================================
 CHANGELOG
===============================================================================
 Version   Date         Author    Description
 -------   ----------   -------   --------------------------------------------
 1.0.0     2026-11-14   joshua    New file.
                        claude
===============================================================================
*/

import type { Express } from 'express';
import type { HaTodoView } from '../shared/chores.ts';
import type { HomeAssistant } from './homeassistant.ts';

export function setup({
  app,
  ha,
  lists,
  shoppingList,
  remindersList,
  broadcast
}: {
  app: Express;
  ha: HomeAssistant | null;
  lists: { id: string; name: string }[];
  shoppingList?: () => string;
  remindersList?: () => string;
  broadcast: (event: string, data: unknown) => void;
}) {
  // a few screens on the Chores page at once ask once
  type TodoListOut = HaTodoView['lists'][number];
  type FullView = HaTodoView & {
    shoppingList?: string;
    shopping?: TodoListOut;
    remindersList?: string;
    reminders?: TodoListOut;
  };
  let last: { at: number; v: Promise<FullView> } | null = null;
  const shopIdOf = () => (shoppingList?.() || '').trim();
  const remIdOf = () => (remindersList?.() || '').trim();
  const allowed = (id: unknown) =>
    typeof id === 'string' &&
    (lists.some(l => l.id === id) || (shopIdOf() !== '' && shopIdOf() === id) || (remIdOf() !== '' && remIdOf() === id));
  async function loadOne(id: string, name: string) {
    if (!ha) return { id, name, items: [] };
    try {
      const items = await ha.todoItems(id);
      return {
        id,
        name,
        items: items.map(i => ({ uid: i.uid, title: i.summary, done: i.status === 'completed' }))
      };
    } catch (e) {
      return { id, name, items: [], problem: (e as Error).message };
    }
  }
  async function view(): Promise<FullView> {
    if (!ha) return { lists: [] };
    const shopId = shopIdOf();
    const remId = remIdOf();
    const outLists = await Promise.all(lists.map(l => loadOne(l.id, l.name)));
    let allMeta: { id: string; name: string }[] | null = null;
    const resolveName = async (id: string, fallback: string) => {
      const existing = outLists.find(l => l.id === id);
      if (existing) return existing.name;
      if (!allMeta) {
        try {
          allMeta = await ha.todoLists();
        } catch {
          allMeta = [];
        }
      }
      return allMeta.find(t => t.id === id)?.name || fallback;
    };
    let shopping: TodoListOut | undefined;
    if (shopId) {
      shopping = outLists.find(l => l.id === shopId) || (await loadOne(shopId, await resolveName(shopId, 'Shopping List')));
    }
    let reminders: TodoListOut | undefined;
    if (remId) {
      reminders = outLists.find(l => l.id === remId) || (await loadOne(remId, await resolveName(remId, 'Reminders')));
    }
    return {
      lists: outLists,
      ...(shopId ? { shoppingList: shopId, shopping } : {}),
      ...(remId ? { remindersList: remId, reminders } : {})
    };
  }
  const fresh = () => {
    if (!last || Date.now() - last.at > 15e3) last = { at: Date.now(), v: view() };
    return last.v;
  };

  app.get('/api/chores/ha', async (_req, res) => {
    res.set('Cache-Control', 'no-store').json(await fresh());
  });

  // ------------------- //
  // | Ticking one off | //
  // ------------------- //
  app.post('/api/chores/ha-check', async (req, res) => {
    const { list, uid, done } = (req.body || {}) as { list?: unknown; uid?: unknown; done?: unknown };
    if (!ha || !allowed(list) || typeof uid !== 'string' || uid.length > 300)
      return res.status(404).json({ error: 'That list isn’t on the board' });
    try {
      await ha.setTodo(String(list), uid, !!done);
    } catch (e) {
      return res.status(502).json({ error: 'Home Assistant didn’t take it: ' + (e as Error).message });
    }
    last = null;
    broadcast('chores', { at: Date.now() });
    res.json(await fresh());
  });

  // ------------------ //
  // | Adding an item | //
  // ------------------ //
  app.post('/api/chores/ha-add', async (req, res) => {
    const { list, item } = (req.body || {}) as { list?: unknown; item?: unknown };
    const text = typeof item === 'string' ? item.trim().slice(0, 200) : '';
    if (!ha || !allowed(list)) return res.status(404).json({ error: 'That list isn’t on the board' });
    if (!text) return res.status(400).json({ error: 'What should be added?' });
    try {
      await ha.addTodo(String(list), text);
    } catch (e) {
      return res.status(502).json({ error: 'Home Assistant didn’t take it: ' + (e as Error).message });
    }
    last = null;
    broadcast('chores', { at: Date.now() });
    res.json(await fresh());
  });

  // ⚙️ Board: the to-do lists Home Assistant has, to pick from
  app.get('/api/board-settings/ha-todos', async (_req, res) => {
    if (!ha) return res.status(404).json({ error: 'Only in the Home Assistant app' });
    try {
      res.set('Cache-Control', 'no-store').json({ lists: await ha.todoLists() });
    } catch (e) {
      res.status(502).json({ error: 'Home Assistant didn’t answer: ' + (e as Error).message });
    }
  });
}
