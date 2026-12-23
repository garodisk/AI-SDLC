# Plan: building the Accountable MVP

This plan builds what `docs/spec.md` describes, for the intent in `docs/intent.md`, with the stack in `docs/TECH_STACK.md`. The look is `docs/mockups/4-chosen.html`. If this plan and the spec disagree, the spec wins, and this plan gets fixed.

It has four sections:
- **Files that change:** what gets created.
- **Order of work:** the phases, each ending with every test passing.
- **Risks:** what could go wrong and what we decided against.
- **Proof:** the tests that show it's done.

## Files that change

Nothing in the repo exists for the app yet, so almost everything is new. `README.md` stays as it is (it's the course's guide).

### Repo root

| File | What it's for |
|---|---|
| `package.json` | npm workspaces (`frontend`) and every command: `dev`, `test`, `seed`, plus `dev:api`, `dev:web`, `test:api`, `test:web` and `test:e2e`, which `dev` and `test` use, and `api:types` (see [API types](#api-types)). Dev dependencies: `concurrently` and `@playwright/test`. |
| `package-lock.json` | Locked npm versions. |
| `pyproject.toml`, `uv.lock`, `.python-version` | The Python 3.12 backend project managed by uv. Dependencies: `fastapi`, `uvicorn`, `sqlalchemy`, `pydantic`, `alembic`. Dev dependencies: `pytest`, `httpx`. |
| `alembic.ini` | Points Alembic at `backend/migrations/`, so `uv run alembic revision --autogenerate -m "…"` makes the next migration. The database URL comes from `config.py`, not this file. |
| `playwright.config.ts` | End-to-end setup: Google Chrome (`channel: 'chrome'`), one worker, and its own servers on ports 8100 (API) and 5174 (web) with a test database. |
| `scripts/dev.mjs` | Starts the API and the web app together, cross-platform, and stops both on Ctrl+C. Runs `uv sync` first, so a fresh clone works after `npm install`. |
| `.gitignore` | Adds `data/`, the folder for the local database. |
| `docs/STATUS.md` | How to install, run, test and reset, and what's done. |

### Backend: `backend/app/`

| File | What it's for |
|---|---|
| `__init__.py` | Package marker. |
| `config.py` | The database path. It's `data/accountable.db` by default, overridden by the `ACCOUNTABLE_DB` environment variable or the `--db` option, which is how the tests point at their own database. |
| `clock.py` | `today()` and `now()` in local time, in one place, so tests can freeze the date. |
| `db.py` | SQLAlchemy Core: the engine (with `PRAGMA foreign_keys=ON` on every connection), the `MetaData` and the four tables, and `migrate(db_path)`, which runs Alembic's `upgrade head` from code. The tables here are the source that migrations are generated from. |
| `schemas.py` | Pydantic models for every request and response. Validation lives here: required fields, lengths, email format, value ≥ 0, probability 0–100. One file until it gets too big to read, then split by area. |
| `stages.py` | Everything about stages: `STAGES`, `OPEN_STAGES`, `USUAL_PROBABILITY`, `is_late()`, and the stage rules in one function, `change_stage(conn, deal, new_stage, *, probability=None)`. It sets the probability, the close date for Won and Lost, makes the contact a customer on Won, and writes the stage-change entry. |
| `organizations.py`, `contacts.py`, `deals.py`, `activities.py` | One module per kind of record, holding its reads and writes as plain functions that take a connection: list rows with their counts, get one with what its page shows, create, update, delete and delete impact. `activities.py` also has the timelines (a contact's includes their deals' activities) and `is_overdue()`. A module may call another's functions, but never its routers. |
| `pipeline.py` | The board: `get_board(conn)` (deals by stage in position order, with column and board totals) and `move(conn, deal_id, stage, index)`, which takes the card out of its column, puts it at `index` in the target column, renumbers both columns from 0, and calls `stages.change_stage` if the stage changed. |
| `dashboard.py` | Every dashboard figure, worked out in SQL: headline figures, 12 months of won revenue and won/lost counts, open pipeline by stage, the funnel, follow-ups, and recent activity. |
| `seed.py` | Builds the sample data relative to today, with a fixed random seed so it's the same every time. `reset(conn)` empties the tables and refills them. `python -m backend.app.seed [--db PATH]` is the reset command. |
| `routers/organizations.py`, `routers/contacts.py`, `routers/deals.py`, `routers/activities.py`, `routers/pipeline.py`, `routers/dashboard.py` | The JSON API (see [The API](#the-api)). Routers only deal with HTTP: they open a transaction, call the matching module, and turn "not found" and rule errors into 404, 409 and 422. No SQL in routers. |
| `openapi.py` | `python -m backend.app.openapi PATH` writes the app's OpenAPI description to a file, without starting a server. |
| `main.py` | `create_app()`, the FastAPI app with the routers under `/api`, error responses as `{ "detail": … }`, and at startup running `migrate()` and seeding if the database is new. |

**Migrations:** `backend/migrations/` holds Alembic's `env.py` (using `db.metadata` and the path from `config.py`, with `render_as_batch=True`, which SQLite needs to change columns) and `versions/0001_initial.py`, which creates the four tables and their indexes. Every later change to the tables is a new migration, so your own data survives upgrades. The app, the seed command and the tests all reach the database through `migrate()`, so they always run the same schema.

**Adding a kind of record later** means: a table in `db.py` plus a migration, a module, a router, its schemas, an API file and a pages folder on the frontend. Nothing shared needs editing apart from registering the router and the route.

Backend tests go in `backend/tests/`: `conftest.py` and one file per area (listed under [Proof](#proof)).

### Database tables

| Table | Columns |
|---|---|
| `organizations` | `id`, `name`, `website`, `industry`, `notes`, `created_at`, `updated_at` |
| `contacts` | `id`, `name`, `email`, `phone`, `job_title`, `organization_id` → organizations ON DELETE SET NULL, `status` (lead, qualified, customer), timestamps |
| `deals` | `id`, `name`, `organization_id` → organizations NOT NULL ON DELETE CASCADE, `contact_id` → contacts ON DELETE SET NULL, `stage`, `value` (integer dollars), `probability` (integer), `close_date`, `position` (integer, its place in the column), timestamps |
| `activities` | `id`, `type` (note, call, email, stage_change), `contact_id` → contacts ON DELETE CASCADE, `deal_id` → deals ON DELETE CASCADE, `description`, `occurred_at`, `follow_up_date`, `done`, timestamps. A CHECK requires exactly one of `contact_id` and `deal_id`. |

The foreign keys implement the spec's delete rules:
- An organization's contacts are kept, unlinked.
- Its deals are deleted, and their activities go with them.
- A contact's activities are deleted, and their deals are unlinked.

Indexes cover every foreign key and `deals(stage, position)`.

### The API

| Endpoint | What it does |
|---|---|
| `GET /api/organizations` | Rows with contact count, open deal count and open value. |
| `POST`, `GET /{id}`, `PUT /{id}`, `DELETE /{id}` | One organization. GET includes its contacts and deals. |
| `GET /api/organizations/{id}/delete-impact` | `{contacts, deals, activities}`. The same exists for contacts and deals. |
| `GET /api/contacts?status=` | Rows with the organization name. |
| `POST`, `GET /{id}`, `PUT /{id}`, `DELETE /{id}` | One contact. GET includes the organization, their deals and their timeline. |
| `GET /api/deals?filter=open\|won\|lost\|all` | Rows with names, expected revenue and `is_late`. |
| `POST`, `GET /{id}`, `PUT /{id}`, `DELETE /{id}` | One deal. GET includes the timeline. |
| `PUT /api/deals/{id}` details | A stage change goes through `stages.change_stage`. Probability is applied only if the request includes it; the form sends it only when the user typed one. |
| `GET /api/pipeline` | Deals grouped by stage in position order, with each column's and the board's totals. |
| `POST /api/deals/{id}/move` | `{stage, index}` changes the stage and the position in one transaction. It returns the updated board. |
| `POST /api/activities` | `{type, contact_id \| deal_id, description, occurred_at, follow_up_date?}` |
| `PUT /api/activities/{id}`, `DELETE /api/activities/{id}` | These answer 409 for stage-change entries. |
| `POST /api/activities/{id}/done` | `{done: bool}`, which also powers Undo. |
| `GET /api/dashboard` | Everything the dashboard shows, in one response. |

The server works out `is_late`, `is_overdue` and `expected_revenue`, so they have one definition. The frontend repeats `isLate` only to redraw a card the moment it moves.

### Frontend: `frontend/`

| File | What it's for |
|---|---|
| `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html` | Vite + React + TypeScript. Vite proxies `/api` to the API port, opens the browser on `npm run dev`, and runs Vitest with jsdom. The workspace's `test` script runs `tsc --noEmit` first, so type errors fail `npm test`. Dev dependency `openapi-typescript` for the generated types. |
| `src/main.tsx`, `src/App.tsx` | The React Router routes from the spec, inside the app shell, with a TanStack Query client. |
| `src/styles/tokens.css`, `src/styles/global.css` | Brand colours, text shades, tints, radii, shadows, spacing and the type scale as CSS variables. The fonts come from `@fontsource/instrument-sans`, `@fontsource/instrument-serif` and `@fontsource/jetbrains-mono`. |
| `src/api/client.ts` | A fetch wrapper that raises the server's `detail`. |
| `src/api/openapi.json`, `src/api/schema.ts` | Generated by `npm run api:types`, never edited by hand (see [API types](#api-types)). |
| `src/api/organizations.ts`, `contacts.ts`, `deals.ts`, `activities.ts`, `pipeline.ts`, `dashboard.ts` | One file per area: its types (named aliases of the generated ones, such as `type Deal = components['schemas']['Deal']`), its query keys, and its TanStack Query hooks. `pipeline.ts` holds the optimistic move. Each write hook lists which keys it refreshes, so after a move it's plain to see that deals, the dashboard and timelines are refetched. |
| `src/lib/format.ts` | Money (`$48,500`, `$48k`), percentages, dates ("12 Mar 2026"), and relative times ("2 hours ago", via `date-fns`). |
| `src/lib/stages.ts` | Stage and status labels, colours, usual probabilities, `isOpen` and `isLate`. Keyed by the generated `Stage` type, so a stage added or renamed on the server is a compile error here until it's handled. The usual probabilities are the one thing kept in both Python and TypeScript; a test on each side pins them to the intent's numbers. |
| `src/lib/followups.ts` | Groups follow-ups into Overdue, Today and Next 7 days. |
| `src/lib/board.ts` | `applyMove(board, dealId, stage, index)`, which redraws the board and its totals locally for the optimistic move. |
| `src/components/AppShell.tsx`, `Sidebar.tsx` | The Midnight sidebar, which turns into a 72px icon rail below 1440px wide. |
| `src/components/PageHeader.tsx`, `Panel.tsx`, `EmptyState.tsx`, `Icon.tsx` | Layout pieces. `Icon` wraps `lucide-react`. |
| `src/components/DataTable.tsx` | TanStack Table with search, sortable headings (with arrows and `aria-sort`), a sticky header, clickable rows, and Edit and Delete buttons on each row. |
| `src/components/StageChip.tsx`, `StatusChip.tsx`, `LateTag.tsx` | Chips are a tint with Midnight text and a colour dot. |
| `src/components/FormDialog.tsx`, `ConfirmDeleteDialog.tsx`, `Toaster.tsx` | Radix Dialog and Toast. The delete dialog loads the delete impact and writes the spec's message. |
| `src/components/fields/` | Text, number, date, select, and a searchable combobox (Radix Popover + `cmdk`), all wired to React Hook Form with Zod schemas. |
| `src/components/Timeline.tsx`, `LogActivityForm.tsx` | A record's timeline and the form for logging an activity. |
| `src/pages/dashboard/` | `DashboardPage`, `KpiTile`, `RevenueChart`, `WonLostChart` (Recharts), `StageBreakdown`, `Funnel`, `FollowUps`, `RecentActivity`. |
| `src/pages/pipeline/` | `PipelinePage`, `PipelineBand`, `Board`, `Column`, `DealCard`, `CardMenu` (Move to stage, Edit, Delete). Built on dnd-kit `core` + `sortable`, with keyboard sensors. |
| `src/pages/deals/` | `DealsPage`, `DealPage`, `DealForm`, `StageStepper`. |
| `src/pages/contacts/` | `ContactsPage`, `ContactPage`, `ContactForm`. |
| `src/pages/organizations/` | `OrganizationsPage`, `OrganizationPage`, `OrganizationForm`. |
| `src/**/*.test.ts(x)` | Vitest tests, next to the code they test (listed under [Proof](#proof)). |

### API types

The frontend's types come from the server, so the two can't drift apart.

1. `npm run api:types` runs `uv run python -m backend.app.openapi frontend/src/api/openapi.json`, then `openapi-typescript` (a frontend dev dependency) turns that file into `frontend/src/api/schema.ts`.
2. Both generated files are committed, so the frontend builds without the backend running.
3. `backend/tests/test_openapi.py` fails if the committed `openapi.json` differs from the app's, with a message saying to run `npm run api:types`.
4. Stages, statuses and activity types are Python `Literal` types in `schemas.py`, so they arrive in TypeScript as unions. Renaming a field or a stage on the server is then a compile error in the frontend, which `npm test` catches through `tsc --noEmit`.

### End-to-end: `e2e/`

| File | What it's for |
|---|---|
| `fixtures.ts` | Before each test, it resets the test database by running `uv run python -m backend.app.seed --db <test db>`. It also fails any test that logs a console error. |
| One `*.spec.ts` per area | Listed under [Proof](#proof). |

## Order of work

Each phase ends with `npm test` passing, which makes it a safe place to stop or commit.

### Phase 1: Skeleton and one command each

1. **Python project:** add `pyproject.toml` and `.python-version`, then run `uv add` for the runtime and dev dependencies.
2. **Backend skeleton:** `backend/app/main.py` with `GET /api/health`, plus `config.py`, `clock.py`, and `db.py` with `migrate()` and Alembic set up (`alembic.ini`, `backend/migrations/env.py`, no tables yet).
3. **Frontend:** create `frontend/` with Vite's React + TypeScript template. Install React Router, TanStack Query and Table, Recharts, dnd-kit, Radix, lucide-react, cmdk, React Hook Form, Zod, date-fns, the fontsource packages, openapi-typescript, Vitest, Testing Library and jsdom.
4. **Root commands:** the root `package.json` with workspaces and the scripts, `scripts/dev.mjs`, and `playwright.config.ts`.
5. **Placeholder tests:** one pytest test, one Vitest test and one Playwright test that opens the app and sees "Dashboard".
6. **Check:** `npm install`, `npm run dev` and `npm test` all work.

### Phase 2: Backend records and rules

1. **Schema:** the tables, foreign keys and indexes in `db.py`, the `0001_initial` migration generated from them and checked by eye, and `schemas.py`.
2. **CRUD:** `organizations.py`, `contacts.py`, `deals.py` and `activities.py` with their routers, with validation and 404s. That includes the rule that a deal's contact must belong to the deal's organization (422 if not).
3. **Stage rules:** `stages.py` and `change_stage`, used by both deal edits and moves.
4. **Order and pipeline:** `pipeline.py` (`get_board` and `move`) and its router. A new deal goes to position 0 of its column, and the rest of the column shifts down.
5. **Deletes:** delete impact and deletes, relying on the foreign keys and checked by tests.
6. **Activities:** timelines, done and undone, and refusing edits to stage-change entries.
7. **API types:** `openapi.py`, the `api:types` script and `test_openapi.py`, so every later API change regenerates the frontend's types.
8. **Tests:** the pytest tests for all of the above, written alongside.

### Phase 3: Sample data and dashboard figures

1. **Sample data:** `seed.py`, sized as the spec says, and checked by tests that it is:
   - **Complete:** every status, every stage, every month with a win, 3–4 late deals, and overdue, today and next-7-days follow-ups.
   - **Consistent:** stage-change entries for every stage a deal passed, and every customer has a won deal.
2. **Startup:** seeding when the database is new, and the reset command.
3. **Dashboard figures:** `dashboard.py` and `GET /api/dashboard`, tested against hand-built data with known answers.

### Phase 4: Frontend foundation

1. **Look:** the tokens and fonts, and the app shell with the sidebar and rail, both matching mockup 4.
2. **Data:** the API client, the generated types, one API file per area with its query keys and hooks, and the `lib/` helpers with their Vitest tests.
3. **Shared components:** DataTable, the dialogs, toasts, chips, fields and empty states.
4. **Stubs:** a stub page for each route, so navigation works end to end.

### Phase 5: Tables and record pages

1. **Organizations:** the table, the page with its contacts and deals panels, the form and delete.
2. **Contacts:** the table with the status filter and counts, the page with their deals and timeline, the form and delete.
3. **Deals:** the table with the stage filter and the Late tag, the page with details, the stage stepper and timeline, the form (organization-filtered contact picker and probability rules) and delete.
4. **Activities:** the log activity form and timeline on contact and deal pages, with edit and delete in a menu and follow-up done.
5. **Tests:** the end-to-end tests for each table and record page.

### Phase 6: Pipeline

1. **Header:** the band with its four figures.
2. **Board:** six equal columns that fill the width, each scrolling up and down on its own.
3. **Cards:** the flat card design, including the late card.
4. **Dragging:** dnd-kit sortable across columns. On drop:
   - The board redraws at once with `applyMove`.
   - Then it calls `POST /move`, and on failure rolls back and shows the error.
   - Then it refreshes the deals, dashboard and timelines.
5. **Keyboard:** the card menu's "Move to stage", which puts the card at the top of the target column, and dnd-kit's keyboard dragging.
6. **Adding:** "+" in a column opens the deal form with that stage chosen.
7. **Tests:** the end-to-end tests, including after a refresh.

### Phase 7: Dashboard

1. **Headline figures:** the four tiles.
2. **Charts:** the revenue line chart and the won/lost bar chart in Recharts, styled as in the spec, each with a screen-reader summary.
3. **Pipeline panels:** the stage breakdown and the funnel.
4. **Follow-ups:** grouped, with done and a 5-second Undo.
5. **Recent activity:** the 10 newest entries.
6. **Tests:** the end-to-end tests showing figures match the data and update after a win or a new follow-up.

### Phase 8: Finish and check

1. **Accessibility:** the keyboard pass on every screen (focus visible, dialogs trap focus and return it, the card menu works), and a contrast check on any new colour pairs.
2. **Empty and error states:** the messages and Undo across every section.
3. **Speed:** time each API call on the sample data; every one should be under 100ms.
4. **Mockup comparison:** Playwright screenshots of every screen at 1280 and 1440 pixels, compared with mockup 4. The dashboard and pipeline should match closely; for the other screens, check they follow its style.
5. **Docs:** `docs/STATUS.md` says how to install and run, the commands, and what's done.
6. **Hand back:** the hands-on walkthrough (success criterion 8) and your daily-use judgement (criterion 11) are yours, at the Test stage.

## Risks

| Risk | What could go wrong | How we handle it |
|---|---|---|
| **Drag and drop** (the riskiest step) | Cards jump, drops land in the wrong place, order is lost after a refresh, or drags are flaky in end-to-end tests. | The server owns the order: every move sends `{stage, index}`, and the server renumbers the affected columns in one transaction. The client redraws optimistically and then takes the server's board. End-to-end tests drag with the mouse in small steps and check again after a reload. The "Move to stage" menu is tested separately, so keyboard users never depend on dragging. |
| **Stage rules drifting** | A probability, close date, contact status or timeline entry is missed on one path, such as edit compared with drag. | One server function, `stages.change_stage`, which both paths call. The tests cover both paths for every rule. |
| **Hand-set probability** | It's unclear whether a hand-set probability survives a stage change made in the same form. | The form refills the probability when the stage changes. The request includes a probability only if the user typed one after that, and only then does the server keep it. Won and Lost are always 100% and 0%. |
| **Dates and "today"** | Late, overdue and Today are off by one near midnight or across time zones. | Everything is local to the one computer. Close dates and follow-up dates are plain dates, and `occurred_at` is a local date and time. `clock.today()` is used everywhere and frozen in tests. |
| **Test isolation** | The tests change your data, or fail when `npm run dev` is running. | The tests use their own database file and their own ports (8100 and 5174). The database is reset before each end-to-end test. pytest uses a temporary database per test. |
| **Cross-platform commands** | Something works on a Mac but fails on Windows, for example `VAR=x cmd` in npm scripts, or path separators. | No shell syntax in npm scripts: options are passed as arguments, and environment variables are set from Node (`scripts/dev.mjs` and Playwright's `webServer.env`). Paths use `pathlib` and `path.join`. |
| **First start for a non-technical user** | `npm run dev` fails on a fresh machine. | The prerequisites are Node 24+, uv and Chrome. `STATUS.md` says "install once with `npm install`, then `npm run dev`". `dev.mjs` runs `uv sync` and opens the browser on the dashboard. |
| **Delete rules** | Foreign key actions silently don't run in SQLite. | `PRAGMA foreign_keys=ON` on every connection, plus tests that check what's left after each kind of delete. |
| **Changing the tables later** | A new field after launch means resetting your real data. | Alembic from the first commit. Every table change is a migration, and `test_migrations.py` fails if `db.py` and the migrations disagree. |
| **Frontend and backend drifting** | A renamed field shows up as a blank cell instead of an error. | The frontend's types are generated from the API's OpenAPI description, and `test_openapi.py` fails if they're stale. |
| **Contrast and brand** | New colour pairs slip below WCAG AA. | Only the tokens in the spec's colour table are used. Phase 8 checks contrast on every screen. |
| **Offline** | The app needs the internet. | Fonts are bundled through fontsource, and there are no CDNs or external calls. The end-to-end run blocks any request that isn't to localhost. |
| **Charts at full width** | On very wide screens, charts grow too tall or their text grows. | Recharts' `ResponsiveContainer` with fixed heights (about 280px), so the width stretches and the text stays the same size. |
| **Speed** | Slow tables or dashboard. | Counts and totals are worked out in SQL, not with a query per row. With about 300 rows, everything should take a few milliseconds. |

**What we decided against, and why:**
- **The SQLAlchemy ORM:** the stack says Core.
- **A global state library such as Redux:** TanStack Query holds all the server data.
- **Server-side paging and search:** the tables are small, so searching and sorting happen in the browser.
- **Fractional positions for card order:** renumbering one or two columns is simpler and fast at this size.
- **A test-only reset endpoint:** the end-to-end tests run the real reset command instead, which also tests it.
- **Live updates over WebSockets:** there's one user, so refetching after each change is enough.
- **A component library such as MUI:** the brand look is custom, and Radix gives accessible behaviour without imposing a style.

## Proof

`npm test` runs all three suites below and fails if any test fails.

### Backend unit tests (pytest, `backend/tests/`)

| File | Tests |
|---|---|
| `test_organizations.py` | Create, read, update, delete. Name required and length limits. `https://` added to websites. The list's counts and open value. 404 for a missing id. |
| `test_contacts.py` | CRUD. New contacts start as Lead. Email format checked. Filtering by status. An organization is optional. |
| `test_deals.py` | CRUD. Organization required. The contact must belong to the deal's organization. Value ≥ 0. Probability 0–100. The new-deal probability is the stage's usual one unless one is given. Expected revenue and `is_late` (open with a past close date, and never for Won or Lost). The open/won/lost/all filter. |
| `test_stage_rules.py` | Each stage's usual probability. A stage change replaces a hand-set probability. A hand-set probability is kept while the stage stays the same. A probability sent with a stage change is kept. Won is 100%, Lost 0%, and both are locked. Won and Lost set the close date to today. Won makes the contact a customer (and nothing breaks with no contact). Moving out of Won or Lost changes only the stage and probability. Every change writes exactly one "Moved from X to Y" entry. The edit path and the move path give identical results. |
| `test_pipeline_move.py` | Moving within a column, to another column's top, middle and bottom, and to an empty column. Positions stay 0…n−1 with no gaps or repeats in both columns. Moves persist. Column and board totals. A new deal goes to the top of its column. |
| `test_activities.py` | Creating on a contact or a deal, but not both or neither. Description required. Editing and deleting. Stage-change entries answer 409 to edits and deletes. Done and undone. `is_overdue`. |
| `test_timeline.py` | Newest first. A deal's timeline has its own entries only. A contact's timeline adds their deals' activities and stage changes, labelled with the deal. |
| `test_deletes.py` | For an organization, a contact and a deal: the delete-impact counts, then what's left afterwards. An organization's contacts are kept and unlinked, while its deals and their activities go. A contact's activities go, while their deals are kept with no contact. A deal's activities and stage changes go. |
| `test_dashboard.py` | On hand-built data with known answers, frozen at a fixed today: revenue won this month and the difference from last month, open pipeline, expected revenue, win rate, 12 monthly revenue and won/lost figures (including zero months), open pipeline by stage, funnel values and counts (including that each stage is ≥ the next and Lost is left out), follow-up groups at their edges (yesterday, today, day 7, day 8, done), and recent activity (10 newest, stage changes included). |
| `test_seed.py` | The sample data's counts are within the spec's ranges. Every status and stage is present. Every one of the last 12 months has a win. 3–4 late deals. Follow-ups in each group. Every customer has a won deal. The data is the same twice running with the same date. Reset replaces changed data. A new database is seeded at startup. |
| `test_validation.py` | Bad input gives 422 with a readable `detail`. Unknown ids give 404. |
| `test_migrations.py` | A new database migrated to the latest version has exactly the tables, columns and indexes in `db.py` (Alembic's compare finds no differences, so no migration was forgotten). Migrating twice changes nothing. |
| `test_openapi.py` | The committed `frontend/src/api/openapi.json` matches the app's OpenAPI description. |

### Frontend unit tests (Vitest, next to the code)

| File | Tests |
|---|---|
| `lib/format.test.ts` | Money in full and short forms with `$`, percentages, dates in the spec's format, and relative times. |
| `lib/stages.test.ts` | Usual probabilities, open stages, and `isLate` at its edges. |
| `lib/followups.test.ts` | Grouping into Overdue, Today and Next 7 days at the edges, and done ones left out. |
| `lib/board.test.ts` | `applyMove` within a column and across columns, with column and board totals redone, and a move to Won or Lost dropping out of expected revenue. |
| `components/DataTable.test.tsx` | Search matches any text column, ignoring case. The "No matches" message and Clear. Sorting text, numbers and dates, both ways. |
| `components/ConfirmDeleteDialog.test.tsx` | The message for each record type, with counts, singular and plural, and "their". Focus starts on Cancel. |
| `pages/deals/DealForm.test.tsx` | The contact picker shows only the chosen organization's contacts. Changing the stage refills the probability. Probability is locked for Won and Lost. Required-field errors. |
| `pages/dashboard/FollowUps.test.tsx` | Ticking marks done, and Undo brings it back. |

### End-to-end tests (Playwright in Google Chrome, `e2e/`)

Every test fails on any browser console error. Each spec covers the success criteria shown.

| File | Criteria | Tests |
|---|---|---|
| `start.spec.ts` | 1 | The app opens on the dashboard with sample data. Every section has rows or cards. |
| `organizations.spec.ts` | 2, 3 | Add, search, sort, edit and delete (the dialog shows the counts). The organization page shows its contacts and deals. Changes survive a reload. |
| `contacts.spec.ts` | 2, 3 | Add a lead, a qualified contact and a customer. Filter by status. Search, sort, edit and delete. The contact page shows the organization and timeline. Changes survive a reload. |
| `deals.spec.ts` | 2, 3, 4 | Add, search, sort, edit and delete. Late deals show "Late". The deal page shows its details and timeline. Changing the stage on the page writes the timeline entry. Changes survive a reload. |
| `pipeline.spec.ts` | 4 | Dragging a card to another column changes its stage and probability, which the Deals table also shows. Dragging higher and lower within a column persists after a reload. Column and board totals change straight after a drop. A deal added with a column's "+" starts at that stage. Late cards show "Late". Moving to Won sets today's close date and makes the contact a customer. "Move to stage" works by keyboard. |
| `activities.spec.ts` | 5 | Log a note, call and email with a follow-up on a contact and on a deal. They appear newest first. Stage changes appear in the timeline. Edit and delete an activity. |
| `dashboard.spec.ts` | 6, 7 | The figures match `GET /api/dashboard`, and the line chart, bar chart, stage breakdown and funnel are all present. Winning a deal raises revenue won and the win rate. A new follow-up shows under the right group and leaves when marked done. |
| `reset.spec.ts` | 2 | After changes, the reset command brings back the sample data. |
| `layout.spec.ts` | 7, 10 | At 1280 and 1440 pixels, no page scrolls sideways and all six pipeline columns are visible. At 1280 the sidebar is a rail. Every screen can be reached by keyboard, and focus is visible. |
| `speed.spec.ts` | 9 | Every screen shows its data within a second of navigating to it. |

### Checked by hand, at the Test stage

- **Criterion 8:** a full walkthrough in Chrome as a salesperson would use it, checking every screen against mockup 4 by eye, with the console open.
- **Criterion 10:** a keyboard-only pass and a contrast check.
- **Criterion 11:** your judgement of whether you'd use it every day.
