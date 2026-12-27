# Technical design

Part of the [Accountable spec](../spec.md).

This follows `docs/TECH_STACK.md`.

## Structure

- **`backend/`:** a FastAPI app with SQLAlchemy Core tables (no raw SQL, except SQLite's foreign-key pragma and the one statement in `backend/app/rls.py`, `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` for each table, which SQLAlchemy Core has no construct for), keeping its data in Postgres on Supabase, through the session pooler named by `DATABASE_URL`. In test mode and in the tests it uses a SQLite file of its own instead, named by `ACCOUNTABLE_DB`. When the database is new, it's filled with the sample data. Alembic migrations in `backend/migrations/` run when the API starts and change the tables, on Postgres and SQLite alike, so the data survives upgrades. In production it also serves the built frontend (see [Deployment](deployment.md)).
  - One module per kind of record (`organizations.py`, `contacts.py`, `deals.py`, `activities.py`), plus `stages.py` (the stage rules), `pipeline.py` (the board and moves), `dashboard.py`, `search.py` (the top bar's search), `settings.py` (each person's stored preferences, such as the theme), `auth.py` (checking the token and working out who is signed in), `people.py` (the people who have signed in, and their names and initials) and `seed.py`.
  - Routers in `backend/app/routers/` only handle HTTP. They open a transaction, call a module, and turn "not found", rule errors and a missing or bad token into 404, 409, 422 and 401. Every router except the open routes sits behind the sign-in check.
- **`frontend/`:** React with TypeScript and Vite, served on its own port in development, with Vite proxying `/api` to the backend.
  - One API file per area in `frontend/src/api/`, holding its types, query keys and TanStack Query hooks.
  - The API types are generated from the backend's OpenAPI description by `npm run api:types`, and a backend test fails if they're out of date.
  - Pages are in `frontend/src/pages/<section>/`, shared components in `frontend/src/components/`, and logic such as formatting, stages, follow-up grouping, the board's optimistic move, the theme (reading and setting the choice of light, dark or system, working out the mode from it and the device's setting, and applying it to the document root) and the session (signing in with Supabase Auth using the publishable key, keeping and renewing the session, and sending its token with every request) in `frontend/src/lib/`. The sign-in screen is in `frontend/src/pages/sign-in/`, and the top bar, the search box and the user menu are shared components. The colours are CSS custom properties on the document root, and a `data-theme` attribute of `light` or `dark` selects the set, so a change of mode swaps the token values with no per-screen overrides. A settings API file loads the person's stored choice and saves a change, and the last choice is cached in the browser so the right theme shows on first paint, before the backend answers.
- **`e2e/`:** Playwright tests in Google Chrome, which start their own API and web servers on ports 8100 and 5174 with their own database, in test mode (see [Test mode](auth.md#test-mode)). They sign in through the sign-in screen with the built-in test account.
- **Root `package.json`:**
  - `npm run dev` starts both, signed in against Supabase.
  - `npm run dev:test` starts both in test mode, with a database of their own.
  - `npm start` builds the frontend and starts the one service that serves it and the API, the way Render runs it.
  - `npm test` runs pytest, then tsc and Vitest, then Playwright, carrying on after a failure, and exits with 1 if any failed.
  - `npm run seed` resets the data to the sample data, asking first when the database is Supabase's (see [Platform](platform.md)).
  - `npm run api:types` regenerates the frontend's API types.

## Libraries

- **TanStack Table** for the tables.
- **Recharts** for the charts.
- **dnd-kit** for the pipeline, with keyboard support.
- **React Router** for the routes.
- **TanStack Query** for loading data and optimistic updates.
- **Radix UI** primitives for dialogs, menus, popovers, tooltips and toasts, which handle accessibility.
- **cmdk** for the searchable pickers.
- **React Hook Form** and **Zod** for forms and their validation.
- **date-fns** for relative times.
- **Lucide** for icons.
- **`@fontsource`** for the bundled fonts.

## API

JSON over `/api`. Errors return a status code with `{ "detail": "message" }`, and the message is shown to the user. Every route needs a signed-in person, except the open ones marked below (see [Sign-in and people](auth.md)).

| Method and path | Does |
|---|---|
| `GET /api/organizations` | Rows with contact count, open deal count and open value. |
| `POST /api/organizations`, `GET/PUT/DELETE /api/organizations/{id}` | One organization. GET includes its contacts and deals. |
| `GET /api/organizations/{id}/delete-impact` | The counts the delete dialog shows. The same exists for contacts and deals. |
| `GET /api/contacts?status=` | Rows with the organization name, optionally filtered by status. |
| `POST /api/contacts`, `GET/PUT/DELETE /api/contacts/{id}` | One contact. GET includes their organization, deals and timeline. |
| `GET /api/deals?filter=open\|won\|lost\|all` | Rows with names, expected revenue and whether they're late. The filter defaults to open. The Deals page loads `all` and filters in the browser. |
| `POST /api/deals`, `GET/PUT/DELETE /api/deals/{id}` | One deal. GET includes its organization, contact and timeline. PUT keeps a probability only if the request includes one. |
| `POST /api/deals/{id}/move` | `{ stage, index }`: puts the card at `index` (from 0 at the top) in the stage's column, applying the stage rules, and returns the board. |
| `GET /api/pipeline` | The deals by stage in position order, with each column's and the board's totals. |
| `GET /api/activities` | Every activity and stage-change entry, newest first. |
| `POST /api/activities`, `PUT/DELETE /api/activities/{id}` | One activity. Stage-change entries answer 409 to PUT and DELETE. |
| `POST /api/activities/{id}/done` | `{ done }`: marks a follow-up done or not done, which also powers Undo. |
| `GET /api/dashboard` | Every dashboard figure, worked out on the server from the data. |
| `GET /api/search?q=` | Up to 5 organizations, 5 contacts and 5 deals whose names contain `q`, ignoring case, with the details the results show (see [Search](search.md)). A blank `q`, or one longer than 120 characters (the longest a name can be), returns empty lists. |
| `GET /api/me` | The signed-in person: id, email, name and initials. |
| `GET /api/settings` | The signed-in person's stored preferences, including the theme (`light`, `dark` or `system`). |
| `PUT /api/settings` | Updates one of their preferences, such as the theme. |
| `GET /api/config` | Open. How the browser signs in: the mode (`supabase` or `test`) and, in Supabase mode, the project URL and the publishable key. |
| `POST /api/test-sign-in` | Test mode only, and a 404 everywhere else. Takes the built-in test account's `{ email, password }` and returns a token that the backend accepts in test mode. |
| `GET /api/health` | Open. Answers when the API is up. Render's health check uses it. |

Every organization, contact, deal and activity in a response carries `added_by` and `changed_by`. Each is a person's name, or `null` for sample data, which the browser shows as "Sample data". Creating and changing a record sets them from the token.

The server works out lateness, overdue follow-ups and expected revenue, so each has one definition. The frontend repeats lateness only to redraw a card the moment it moves.

The **stage rules** are in one place on the server, `stages.py`: probability, close date, contact status and the stage-change entry. They apply whether the stage changes by a move or by an edit, and they happen in one database transaction. A move renumbers the affected columns from 0 in the same transaction.

The usual probabilities are kept in both Python and TypeScript, and a test on each side pins them to this spec's numbers.

## Data

| Table | Columns |
|---|---|
| `organizations` | `id`, `name`, `website`, `industry`, `notes`, `created_by` and `updated_by` → people (null for sample data), timestamps |
| `contacts` | `id`, `name`, `email`, `phone`, `job_title`, `organization_id` → organizations ON DELETE SET NULL, `status`, `created_by` and `updated_by` → people, timestamps |
| `deals` | `id`, `name`, `organization_id` → organizations NOT NULL ON DELETE CASCADE, `contact_id` → contacts ON DELETE SET NULL, `stage`, `value` (whole dollars), `probability`, `close_date`, `position`, `created_by` and `updated_by` → people, timestamps |
| `activities` | `id`, `type` (note, call, email, stage_change), `contact_id` → contacts ON DELETE CASCADE, `deal_id` → deals ON DELETE CASCADE, `description`, `occurred_at`, `follow_up_date`, `done`, `created_by` and `updated_by` → people, timestamps. Exactly one of `contact_id` and `deal_id` is set. |
| `people` | `id` (Supabase's user id), `email`, timestamps. One row for each person who has signed in. |
| `settings` | `person_id` → people, `key`, `value`, timestamps. One row per preference per person, with `person_id` and `key` together unique. The theme is stored under the `key` `theme`, with `value` `light`, `dark` or `system`. A migration makes the table per person, and a person who has never chosen has the theme `light`. |

The foreign keys carry out the delete rules, with foreign keys turned on for every SQLite connection.

On Postgres, every table the app creates has row-level security switched on, with no policies. Supabase's own Data API, which the publishable key can reach, then refuses to read or write any of them, and only the backend's own connection can. SQLite has no such setting, so a migration does this only on Postgres.
