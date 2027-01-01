/*
===============================================================================
 Family Chalk Planner | Tests | calendar-meals.test.ts
===============================================================================
 Version:   1.6.3
 Author:    Bear Danley
 Created:   2027-01-01
 Updated:   2027-01-01

 Purpose:
     Tests for time-based meal slot mapping, recipe URL extraction,
     calendar-backed /api/meals with per-occurrence check-offs, and
     POST /api/chores/ha-add.
===============================================================================
 CHANGELOG
===============================================================================
 Version   Date         Author    Description
 -------   ----------   -------   --------------------------------------------
 1.6.3     2027-01-01   bear      New file.
===============================================================================
*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import express from 'express';
import {
  MEAL_SLOT_TIMES,
  extractUrl,
  parseMealSlots,
  setup as setupMeals,
  slotFromTime
} from '../server/meals.ts';
import { setup as setupHaTodos } from '../server/ha-todos.ts';
import type { BoardEvent } from '../server/calendar/ical.ts';

test('parseMealSlots parses valid slots and defaults to dinner', () => {
  assert.deepEqual(parseMealSlots(''), ['dinner']);
  assert.deepEqual(parseMealSlots('bogus,invalid'), ['dinner']);
  assert.deepEqual(parseMealSlots('Breakfast, brunch, LUNCH, dinner, lunch'), [
    'breakfast',
    'brunch',
    'lunch',
    'dinner'
  ]);
});

test('MEAL_SLOT_TIMES uses expected default start times', () => {
  assert.equal(MEAL_SLOT_TIMES.breakfast, '08:00');
  assert.equal(MEAL_SLOT_TIMES.brunch, '11:00');
  assert.equal(MEAL_SLOT_TIMES.lunch, '12:00');
  assert.equal(MEAL_SLOT_TIMES.dinner, '17:00');
});

test('slotFromTime maps time ranges and falls back to primary slot', () => {
  const all = parseMealSlots('breakfast,brunch,lunch,dinner');
  assert.equal(slotFromTime('06:00', all), 'breakfast');
  assert.equal(slotFromTime('10:59', all), 'breakfast');
  assert.equal(slotFromTime('11:00', all), 'brunch');
  assert.equal(slotFromTime('12:00', all), 'lunch');
  assert.equal(slotFromTime('14:59', all), 'lunch');
  assert.equal(slotFromTime('15:00', all), 'dinner');
  assert.equal(slotFromTime('20:59', all), 'dinner');
  assert.equal(slotFromTime(null, all), 'dinner');
  assert.equal(slotFromTime('23:00', all), 'dinner');

  const noBrunch = parseMealSlots('breakfast,lunch,dinner');
  assert.equal(slotFromTime('11:00', noBrunch), 'lunch');
});

test('extractUrl finds first http(s) URL without trailing punctuation', () => {
  assert.equal(extractUrl('No link here'), undefined);
  assert.equal(
    extractUrl('Recipe: https://example.com/tacos.'),
    'https://example.com/tacos'
  );
  assert.equal(
    extractUrl('See http://mealie.local/r/chili, then serve.'),
    'http://mealie.local/r/chili'
  );
});

test('calendar-backed /api/meals and per-occurrence check-offs', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE meals (id TEXT PRIMARY KEY, title TEXT NOT NULL, day TEXT NOT NULL, done INTEGER NOT NULL, sort INTEGER NOT NULL)');
  const store = new Map<string, string>();
  const kv = { get: (k: string) => store.get(k) ?? null, set: (k: string, v: string) => void store.set(k, v) };
  const app = express();
  app.use(express.json());

  const events: (BoardEvent & { description?: string })[] = [
    {
      title: 'Pancakes',
      allDay: false,
      start: '2027-01-03', // Sunday
      end: '2027-01-03',
      time: '8:00am',
      hm: '08:00',
      minutes: 480,
      sort: 480,
      cal: 'Meals',
      ref: { href: 'ev-1', etag: null, rid: null },
      description: 'https://example.com/pancakes'
    },
    {
      title: 'Tacos',
      allDay: true,
      start: '2027-01-05', // Tuesday
      end: '2027-01-05',
      time: null,
      hm: null,
      minutes: null,
      sort: 0,
      cal: 'Meals',
      ref: { href: 'ev-2', etag: null, rid: null }
    },
    {
      title: 'Dentist',
      allDay: false,
      start: '2027-01-05',
      end: '2027-01-05',
      time: '10:00am',
      hm: '10:00',
      minutes: 600,
      sort: 600,
      cal: 'Family'
    }
  ];

  setupMeals({
    app,
    db,
    kv,
    broadcast: () => {},
    today: () => '2027-01-05',
    getEvents: async () => events,
    calendarName: () => 'Meals',
    mealSlots: () => ['breakfast', 'lunch', 'dinner']
  });

  const server = app.listen(0);
  const { port } = server.address() as { port: number };
  try {
    const r1 = await fetch(`http://127.0.0.1:${port}/api/meals`);
    assert.equal(r1.status, 200);
    const body1 = await r1.json();
    assert.equal(body1.mode, 'calendar');
    assert.equal(body1.items.length, 2);
    assert.equal(body1.items[0].t, 'Pancakes');
    assert.equal(body1.items[0].slot, 'breakfast');
    assert.equal(body1.items[0].day, 'sun');
    assert.equal(body1.items[0].url, 'https://example.com/pancakes');
    assert.equal(body1.items[0].done, false);
    assert.equal(body1.items[1].t, 'Tacos');
    assert.equal(body1.items[1].slot, 'dinner');
    assert.equal(body1.items[1].day, 'tue');

    const r2 = await fetch(`http://127.0.0.1:${port}/api/meals/calendar-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'ev-2:2027-01-05', done: true })
    });
    assert.equal(r2.status, 200);
    const body2 = await r2.json();
    assert.equal(body2.items.find((x: { id: string }) => x.id === 'ev-2:2027-01-05').done, true);
  } finally {
    server.close();
  }
});

test('POST /api/chores/ha-add adds item via HA client', async () => {
  const added: { entity: string; item: string }[] = [];
  const fakeHa = {
    todoItems: async () => [],
    todoLists: async () => [{ id: 'todo.shopping_list', name: 'Shopping List' }],
    setTodo: async () => {},
    addTodo: async (entity: string, item: string) => {
      added.push({ entity, item });
    }
  };
  const app = express();
  app.use(express.json());
  setupHaTodos({
    app,
    ha: fakeHa as unknown as Parameters<typeof setupHaTodos>[0]['ha'],
    lists: [{ id: 'todo.shopping_list', name: 'Shopping List' }],
    broadcast: () => {}
  });
  const server = app.listen(0);
  const { port } = server.address() as { port: number };
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/chores/ha-add`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ list: 'todo.shopping_list', item: 'Milk' })
    });
    assert.equal(r.status, 200);
    assert.deepEqual(added, [{ entity: 'todo.shopping_list', item: 'Milk' }]);

    const bad = await fetch(`http://127.0.0.1:${port}/api/chores/ha-add`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ list: 'todo.other', item: 'Milk' })
    });
    assert.equal(bad.status, 404);
  } finally {
    server.close();
  }
});
