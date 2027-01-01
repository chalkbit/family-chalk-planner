# Calendar-Backed Meal Plan & HA Shopping List

Date: 2026-12-31  
Status: Ready for review

## Goal

Let families optionally drive the **Meal Plan** from an existing calendar (Home Assistant, Google, CalDAV, or read-only iCal feed) instead of only the local SQLite `meals` table, with configurable meal slots per day, an optional recipe link, and an optional Home Assistant-backed **Shopping List** beside the meal plan.

This keeps the board calm, offline-safe, and free of external recipe-manager dependencies (Mealie, Tandoor, Alexa Cookbook, etc.) while letting families use whatever calendar and shopping workflow they already have.

## Non-Goals

- No built-in recipe database, scraper, or image fetcher (the server never fetches recipe URLs).
- No Google ↔ Alexa or cross-provider sync inside Family Chalk Planner (external sync belongs in Home Assistant automations or the family's own tools).
- No required text formatting (Markdown headings, bullets, etc.) inside calendar event descriptions—typing formatted text on a wall tablet is awkward.
- No changes for existing installs until a family turns the new settings on.

## 1. Opt-In Calendar Source for Meals

Add two optional settings in **Board Settings** (`server/settings.ts`, default off):

- `mealsCalendar`: `{ source, id, name }` — pick any calendar already connected through `server/calendar/source.ts` (Home Assistant, Google, CalDAV, or read-only feed).
- `mealSlots`: ordered list of strings (default: `["Dinner"]`). Examples: `["Breakfast", "Lunch", "Dinner"]`, `["Brunch", "Dinner"]`, or custom labels.

### Behavior

- **Unset (default):** `server/meals.ts` continues using the local SQLite `meals` table unchanged.
- **Set:** `GET /api/meals` returns the current week's events from the selected calendar via `source.ts`, reusing `server/calendar/cache.ts` for offline display.
- **Read-only calendars:** meals display normally; editing controls are disabled with a clear note.
- **Writable calendars:** adding, editing, or deleting a meal writes straight back to the calendar event.
- **Ticked off ("done"):** stays local to the board, keyed by `eventUid:date`, so checking off tonight's dinner never alters the calendar event and recurring meals reset cleanly each week.

### Mapping Calendar Events to Meal Slots

Use **event start times** so event titles stay clean in Google, Apple, and Home Assistant calendars (no tags or prefixes required):

- **When adding/editing from the board:** the meal-slot dropdown saves the event at that slot's default time:
  - Breakfast → `08:00`
  - Brunch → `11:00`
  - Lunch → `12:00`
  - Dinner → `17:00`
- **When added directly in the calendar:** timed events fall into the matching slot by time range:
  - `06:00–10:59` → Breakfast
  - `11:00–14:59` → Lunch *(or Brunch if enabled and starting right around `11:00`)*
  - `15:00–20:59` → Dinner
- **Fallback:** all-day events (or times outside those ranges) land in the primary/default slot (the last configured slot, e.g., `Dinner`, or the only slot when `mealSlots` has one entry).
- **Optional override:** title prefixes like `Brunch:` are not required, though they can still be supported later if someone wants all-day events assigned to specific slots.

## 2. Meal Details (Tablet-Friendly, No Formatting Required)

A meal card keeps the board minimal (title + slot), and tapping it on a tablet/phone shows its details:

- **Title** (from `SUMMARY`).
- **Recipe link** (from RFC 5545 `URL`, or the first `http(s)://` URL in `DESCRIPTION`). Tap opens the link in a new tab. The server **never fetches** the URL.
- **Notes / description** (plain `DESCRIPTION`, shown as-is without requiring any headings or bullet syntax).
- **Optional tablet-entered fields:** when adding or editing a meal from the board UI on a writable calendar, provide simple separate inputs:
  - Meal slot picker (from `mealSlots`)
  - Title
  - Recipe URL (optional)
  - Notes (optional)
- **What about parsing ingredients from `DESCRIPTION`?** Intentionally **out of scope for v1**. Free-text descriptions often mix instructions, notes, and ingredients, and typing structured markers on a tablet is friction-heavy. If ingredient-to-shopping-list is added later, it should use dedicated input (e.g., quick-add items in the board editor or an explicit companion field) rather than guessing at free-text descriptions.

## 3. Home Assistant-Backed Shopping List

Builds on the existing `server/ha-todos.ts` module and the `ROADMAP.md` item (*"A shopping list beside the meal plan, shared with a Home Assistant to-do list"*).

In Home Assistant, both Shopping Lists and Tasks (Local To-do, Google Tasks, etc.) are exposed under the same `todo.*` domain, so `ha-todos.ts` already supports both.

- Add an optional `shoppingList` setting picking one Home Assistant `todo.*` entity (from the existing `GET /api/board-settings/ha-todos`).
- Show it alongside the Meal Plan when configured.
- Reuse the existing `/api/chores/ha*` routes and extend `server/ha-todos.ts` with `POST /api/chores/ha-add` (editor-only per `server/access/access.ts`), keeping Home Assistant as the source of truth so additions sync automatically to phones, Google Tasks, or Alexa via HA.
- **Future follow-up:** once a meal editor exists with an optional quick-add ingredients field (one item per line, no formatting needed), those items can be sent straight to the configured shopping list.

## 4. Compatibility & Ground Rules

- **Security:** new write routes are editor-only; recipe URLs are rendered as links only (never fetched server-side); event fields pass the existing sanitization/length limits.
- **Demo:** add sample meals (with slots + URL) and shopping-list items in `demo/samples/` so `test/demo-routes.test.ts` stays green.
- **i18n:** add Spanish strings in `shared/i18n-es.ts`.
- **Tests:** unit tests for slot prefix matching, URL extraction, and `ha-add`; Playwright tests for switching between local and calendar-backed meals, multi-slot layouts, and adding a shopping list item.

## Decisions Summary

- **Slot matching:** time-based (`08:00` / `11:00` / `12:00` / `17:00` defaults when saving from the board; `06:00–10:59`, `11:00–14:59`, `15:00–20:59` ranges for external events; all-day/other → primary slot).
- **Check-offs:** local, keyed by `eventUid:date` so each week/occurrence resets cleanly without mutating the calendar.
- **Shopping list:** reuses `/api/chores/ha*` + adds `POST /api/chores/ha-add`, supporting any HA `todo.*` entity (Shopping List, Local To-do, Google Tasks, etc.).
