# Fork Changelog — Bugs & Features

Running tracker of bug fixes and feature additions on `chalkbit/family-chalk-planner`, grouped by upstream status with the **Why** (GitHub issue) and the **Fix** (GitHub PR / commits).

---

## Merged Upstream

| Area | Why (Issue) | Fix (PR) | Status |
| --- | --- | --- | --- |
| Repeating Google calendar events in HA | [#68 — Repeating events from Google calendars in Home Assistant return "bad event"](https://github.com/joshua-d-miller/family-chalk-planner/issues/68) | [PR #71 — Fix changing or deleting repeating events from Home Assistant Google calendars](https://github.com/joshua-d-miller/family-chalk-planner/pull/71) (`fix/google-repeating-events`) | Merged |
| Older tablet popup scrolling | [#69 — Popup cards run off-screen and cannot scroll on older tablets (missing vh fallbacks)](https://github.com/joshua-d-miller/family-chalk-planner/issues/69) | [PR #72 — Keep popup cards scrollable on older tablets and Save in view](https://github.com/joshua-d-miller/family-chalk-planner/pull/72) (`fix/popups-older-browsers`) | Merged |
| Event editor auto-focus | [#70 — Opening an existing event focuses the title field and pops up the keyboard](https://github.com/joshua-d-miller/family-chalk-planner/issues/70) | [PR #73 — Don't auto-focus the title field when opening an existing event](https://github.com/joshua-d-miller/family-chalk-planner/pull/73) (`fix/event-editor-no-autofocus`, commit `2badd15`) | Merged |

---

## Open Upstream PRs

### Path-based reverse proxy support (`BASE_PATH`)
- **Why (Issue):** _TBD (create issue referencing reverse proxy subpath hosting, e.g. `/dev/`, `/planner/`)_
  When running behind a path-based reverse proxy without `X-Ingress-Path`, static assets, webmanifest URLs, icon paths, and pairing cookies resolved to `/` and failed with 404/401 or regenerated pairing codes continuously.
- **Fix (PR):** [PR #78 — Support optional BASE_PATH env var for path-based reverse proxies](https://github.com/joshua-d-miller/family-chalk-planner/pull/78) (`feat/base-path`)
- **Commits (`feat/base-path`):**
  - `0b56813` — Support optional `BASE_PATH` env var for path-based reverse proxies
  - `3b204c5` — Scope pairing cookie path to `baseFor(req)` for subpath proxies
  - `0b475f6` — Prefix webmanifest URLs and icon paths with `baseFor(req)`
- **Cherry-picked commits (`feat/calendar-meals-shopping`):**
  - `3c5cf63` — Support optional `BASE_PATH` env var for path-based reverse proxies
  - `2da7d9f` — Remove full name from test file headers
  - `2719819` — Scope pairing cookie path to `baseFor(req)` for subpath proxies
  - `078690d` — Prefix webmanifest URLs and icon paths with `baseFor(req)`

---

## Pending on `feat/calendar-meals-shopping` (Candidates for Feature PRs)

All features below are opt-in so existing installs keep their default local SQLite behavior.

### 1. Calendar-backed Meal Planner
- **Why (Issue):** _TBD_
  Allow the meal planner to read/write directly from a dedicated Home Assistant calendar (e.g. a synced Google/Mealie/Alexa meals calendar) instead of storing meals only in the local SQLite database. Support multiple meals per day, week navigation, and configurable meal slot labels without checkboxes crossing off calendar events.
- **Fix (PR):** _TBD_ (branch `feat/calendar-meals-shopping`; spec: [2026-12-31-calendar-meals-and-shopping-design.md](superpowers/specs/2026-12-31-calendar-meals-and-shopping-design.md))
- **Commits:**
  - `2ebc9c9` — Add calendar-backed meal plan and HA shopping list support
  - `969c646` — Use single-select dropdowns for meals calendar and HA shopping list
  - `067897f` — Enable adding calendar meals with slot picker and add shopping list to Pantry
  - `62096dd` — Read and write meals/trash calendars directly via HA even if not on main wall
  - `a04a699` — Allow multiple meals per day, sort by slot time, and configure label style (`text` / `icon` / `none`)
  - `82c79e4` — Group multiple meals under one day header in meal sidebar
  - `9c112d6` — Add week arrows, remove checkboxes, allow delete, and show next 7 days in sidebar
  - `610195e` — Align meal sidebar rows inline with hidden duplicate day labels

### 2. HA-backed Shopping List & Pantry Split View
- **Why (Issue):** _TBD_
  Drive a shopping list from a single HA `todo.*` list (which can sync with Google/Alexa) alongside the Pantry inventory, and make moving purchased items from the shopping list into the pantry quick on a tablet.
- **Fix (PR):** _TBD_
- **Commits:**
  - `2ebc9c9` — Add calendar-backed meal plan and HA shopping list support
  - `969c646` — Use single-select dropdowns for meals calendar and HA shopping list
  - `067897f` — Enable adding calendar meals with slot picker and add shopping list to Pantry
  - `dbc7123` — Make Pantry & Shopping a left/right split view with hide toggles
  - `58fc8b9` — Keep saved dropdown selections in admin and exclude shopping list from Chores
  - `7136866` — Add one-tap move from shopping list to pantry
  - `ea510cc` — Open Pantry dialog prefilled (or match existing) when moving from Shopping List

### 3. Calendar-backed Trash & Recycling Schedule
- **Why (Issue):** _TBD_
  Fixed weekly pickup schedules break when holidays shift collection days. Linking trash/recycling to an HA calendar (`TRASH_CALENDAR`) with configurable title matching keeps pickup dates accurate automatically.
- **Fix (PR):** _TBD_
- **Commits:**
  - `6a2e034` — Add optional calendar-backed trash & recycling pickup dates
  - `62096dd` — Read and write meals/trash calendars directly via HA even if not on main wall
  - `7cf76b4` — Add optional `TRASH_MATCH` and `RECYCLE_MATCH` patterns for trash calendar

### 4. Dismissible HA Alerts
- **Why (Issue):** _TBD_
  There was no way to dismiss individual Home Assistant alerts from the board or clear all alerts from the admin console.
- **Fix (PR):** _TBD_
- **Commits:**
  - `93faee9` — Allow dismissing HA alerts on the board and clearing all in admin

### 5. Local Admin Auth Override (`LOCAL_AUTH=1`)
- **Why (Issue):** _TBD_
  When running locally against a remote `HA_API_URL` (for dev/testing), the app treated itself as an HA ingress add-on and blocked direct `/admin` login without an HA sidebar session.
- **Fix (PR):** _TBD_
- **Commits:**
  - `1481d0a` — Allow local admin auth when `LOCAL_AUTH=1` with remote `HA_API_URL`

### 6. Dynamic HA/Alexa Timers & HA Weather Station
- **Why (Issue):** _TBD_
  Surface live Home Assistant / Alexa timers (`timer.*` and `sensor.*_next_timer`) automatically without manual timer setup, and allow selecting a local HA weather entity (`HA_WEATHER_ENTITY`) inside the Weather settings card.
- **Fix (PR):** _TBD_
- **Commits:**
  - `6e797aa` — Add dynamic HA/Alexa timers, HA reminders list, and HA weather station support
  - `084b6c9` — Move HA weather source dropdown into Weather settings card

### 7. Reminders & Tasks Split View (Separate from Chores)
- **Why (Issue):** _TBD_
  Chores (recurring/rotating family assignments) have a different model from general one-off or long-interval tasks and reminders. Separating HA `todo.*` lists out of Chores into a dedicated **Reminders | Tasks** split view keeps Chores focused on native routines while giving each person's synced lists filter chips, show/hide done, and quick-add.
- **Fix (PR):** _TBD_
- **Commits:**
  - `c08d9ee` — Add quick-add task input for Home Assistant to-do lists on Chores _(superseded by `3a3f061`)_
  - `6e797aa` — Add dynamic HA/Alexa timers, HA reminders list, and HA weather station support
  - `3a3f061` — Remove HA to-do lists from Chores page (moved to Reminders & Tasks)
  - `f49347a` — Turn Reminders into left/right split view with HA Tasks, filters, and show/hide done

### 8. Single-Day All-Day Event Pill Style
- **Why (Issue):** _TBD_
  Single-day all-day events rendered as plain text, while multi-day all-day events rendered as outlined pill bubbles. Matching both gives all-day events a consistent visual look across the calendar.
- **Fix (PR):** _TBD_
- **Commits:**
  - `9183ac8` — Style single-day all-day events as pill bubbles matching multi-day bars

---

## Companion Home Assistant Config (outside this repo)

- **Standalone Google Tasks ↔ Alexa Lists & Maintenance Calendar Sync**: `/homeassistant/packages/task_sync/task_sync.yaml` (event-driven + 30-min bidirectional mirror, `calendar.chores` → Google Tasks daily at 05:00 + 30m, `script.task_sync_defer` for deferring due dates).
