# Plan: sign-in, search and a user menu

How `docs/changes/multi-user/intent.md` gets built, so that the product matches `docs/spec.md` and the area files in `docs/specs/` (mainly `auth.md`, `search.md`, `deployment.md`, `app-shell.md`, `records.md` and `technical-design.md`).

It's built in four phases. The first three are the ones in the brief: sign-in and the database, then search, then the user menu. The fourth, serving the built app and deploying it to Render, is needed for success criterion 6, and nothing else covers it.

**Two new dependencies, and the case for them.** The intent allows no new dependency unless the plan makes the case.

- `psycopg[binary]` is the Postgres driver SQLAlchemy needs to reach Supabase. The binary build needs no system library on Render.
- `pyjwt[crypto]` checks Supabase's signed tokens on the server. Supabase publishes its public signing keys, and checking a token against them needs no call to Supabase, so a request stays fast and works without a round trip. The only alternative is to ask Supabase about every token, which adds a network call to every API request. `pyjwt[crypto]` brings in `cryptography`.

**No new frontend dependency.** The browser talks to Supabase Auth with `fetch`: one call to sign in, one to renew the session and one to sign out. That's less code than adding `@supabase/supabase-js`. No `python-dotenv` either: the dev scripts read `.env` with Node's `process.loadEnvFile`.

## Files that change

Every file is listed under one part only, so each part can be built by a different agent at the same time without two agents editing the same file. A tag in square brackets says which phase touches it. `(new)` means created and `(delete)` means removed. A test sits next to the code it tests and belongs to the same part.

The parts meet only at the interfaces under "Agree the interfaces first" in the order of work.

### Part A: backend identity and database

Who is signed in, where the data lives, and the migrations.

- `pyproject.toml`, `uv.lock` [1]: add `psycopg[binary]` and `pyjwt[crypto]`.
- `backend/app/config.py` [1]: reads the settings from the environment. It has two modes, Supabase (the three settings) and test (`ACCOUNTABLE_TEST_MODE=1`, with the SQLite file in `ACCOUNTABLE_DB`). A missing or malformed setting stops the app with one message that names it and never prints a value. Test mode ignores the Supabase settings and refuses to start when `RENDER` is set.
- `backend/app/db.py` [1, 2, 3]:
  - The `people` table, and `created_by` and `updated_by` on organizations, contacts, deals and activities [1].
  - `make_engine`, `migrate` and a new `is_new` take a database target, either a SQLite file or the Postgres URL. The Postgres engine uses a small pool and checks connections before use [1].
  - SQLite's `lower` is replaced by Python's, so case-insensitive matching folds accented letters the way Postgres does [2].
  - `settings` becomes one row per person and preference [3].
- `backend/app/rls.py` (new) [1]: one function that switches on row-level security for a list of tables, and does nothing on SQLite.
- `backend/migrations/env.py` [1]: takes the Postgres URL as well as a SQLite file.
- `backend/migrations/versions/0003_people_and_authors.py` (new) [1]: creates `people`, adds the two author columns, and switches on row-level security for every table on Postgres.
- `backend/migrations/versions/0004_settings_per_person.py` (new) [3]: makes `settings` per person, drops the one shared theme row, and switches on row-level security for it.
- `backend/app/auth.py` (new) [1]: `Person`, `Unauthorized`, `current_person` (the FastAPI dependency), and the two token checkers. The Supabase one checks signature, expiry, issuer and audience against the project's published keys (RS256 and ES256), and takes the keys from a function it's given, so tests never use the network. The test-mode one checks tokens the backend signed itself with a random secret made at start-up, never one written in a file.
- `backend/app/people.py` (new) [1]: the name and initials made from an email, remembering a person the first time their token is accepted (and updating their email if it changed), and the join that record queries use to get the author names.
- `backend/app/routers/__init__.py` [1]: a `CurrentPerson` alias beside `DB`.
- `backend/app/routers/auth.py` (new) [1]: `GET /api/config` (open), `GET /api/me`, and `POST /api/test-sign-in`, which is only registered in test mode.
- `backend/app/settings.py` and `backend/app/routers/settings.py` [3]: read and save a person's own preferences. Light is the default, and System is a valid choice.
- `backend/app/main.py` [1, 2, 4]:
  - The settings, engine and token checker are made at start-up, and migrations run for either database [1].
  - Every router except the open ones sits behind the sign-in check. The 401 answer is `{ "detail": "Sign in to continue." }`. The interactive API docs and the OpenAPI route are switched off in Supabase mode [1].
  - The search router is registered [2].
  - In production it serves the built frontend, with every non-`/api` address answered by `index.html` and an unknown `/api/...` address answered by a 404 with a `detail` [4].
- `backend/tests/conftest.py` [1]: the `client` fixture signs in as a test person by default, so every existing test keeps working. It also adds an `anonymous` client and a helper that makes a token for any email.
- `backend/tests/test_config.py` (new), `test_auth.py` (new), `test_gate.py` (new), `test_people.py` (new) [1].
- `backend/tests/test_migrations.py` [1, 3]: the table list, the model comparison, the row-level security helper, and upgrading a database that already holds data.
- `backend/tests/test_settings.py` [3]: now per person.
- `backend/tests/test_static.py` (new) [4].

### Part B: backend records and search

Recording who made each change, and the search.

- `backend/app/organizations.py`, `contacts.py`, `deals.py`, `activities.py`, `stages.py`, `pipeline.py` [1]: every function that writes takes the person (`None` for sample data) and sets `created_by` and `updated_by`. The rules for what counts as a change are in `docs/specs/records.md`. Every read that returns a record also returns the names of the people who added and last changed it. Renumbering the other cards in a column isn't a change to them.
- `backend/app/schemas.py` [1, 2, 3]: `added_by` and `changed_by` on `Organization`, `Contact`, `Deal` and `Activity` [1]. The search result models [2]. The theme becomes `light`, `dark` or `system` [3].
- `backend/app/routers/organizations.py`, `contacts.py`, `deals.py`, `activities.py`, `pipeline.py` [1]: pass the signed-in person to the module.
- `backend/app/search.py` (new) and `backend/app/routers/search.py` (new) [2]: `GET /api/search?q=`, up to 5 results per kind, names that start with the search first.
- `backend/app/seed.py` [1]: the reset command takes the database from the settings. On a Supabase database it names the database and carries on only if the answer is "yes", and a SQLite file is reset without asking. Sample records have no author. Reset leaves `people` and `settings` alone.
- `frontend/src/api/openapi.json` and `frontend/src/api/schema.ts` (generated) [1, 2, 3]: regenerated with `npm run api:types` at the end of each phase's backend work. Only this part touches them.
- Tests: `backend/tests/test_authors.py` (new) [1] and `test_search.py` (new) [2]. Changed: `test_organizations.py`, `test_contacts.py`, `test_deals.py`, `test_activities.py`, `test_pipeline_move.py`, `test_stage_rules.py`, `test_timeline.py`, `test_dashboard.py`, `test_seed.py` [1], and `test_openapi.py` only if its expectations move.

### Part C: frontend session and sign-in

- `frontend/src/lib/session.ts` (new, with test) [1]: the session as a small store like `lib/theme.ts`. It signs in, keeps the session in the browser, renews it before it runs out, and signs out. Renewing takes a browser lock and re-reads the stored session first, so two tabs don't use the same refresh token twice. In test mode it signs in through `POST /api/test-sign-in` instead.
- `frontend/src/api/client.ts` and `client.test.ts` [1]: sends the token with every request. A 401 ends the session.
- `frontend/src/api/auth.ts` (new, with test) [1]: `useConfig` and `useMe`.
- `frontend/src/pages/sign-in/SignInPage.tsx` (new, with test) and `sign-in.css` (new) [1].
- `frontend/src/App.tsx` and `App.test.tsx` [1, 3]: while the session is unknown, only the page background shows. Signed out, the sign-in screen shows at any address. Signed in, the routes show. The stored-theme hook runs only when signed in, and the cached data is cleared when the session ends. In phase 3 the assertion about the dark-mode toggle goes.

### Part D: frontend top bar, search and user menu

- `frontend/src/components/TopBar.tsx` (new, with test) and `topbar.css` (new) [2, 3]: the top bar, first with the search box [2], then with the user menu at its right [3].
- `frontend/src/components/SearchBox.tsx` (new, with test) and `frontend/src/api/search.ts` (new, with test) [2].
- `frontend/src/components/AppShell.tsx` and `AppShell.test.tsx` [2]: the top bar above the page.
- `frontend/src/components/UserMenu.tsx` (new, with test) [3]: the initials button, the name and email, the three theme choices and Sign out.
- `frontend/src/lib/theme.ts` and `theme.test.ts` [3]: the choice (light, dark or system) is kept apart from the mode now showing. System follows the device's setting live.
- `frontend/src/api/settings.ts` and `settings.test.tsx` [3]: loads and saves the person's own choice, with the same rollback when saving fails.
- `frontend/src/components/ThemeToggle.tsx` and `ThemeToggle.test.tsx` (delete) [3].
- `frontend/src/components/PageHeader.tsx` and `PageHeader.test.tsx`, `frontend/src/pages/pipeline/PipelineBand.tsx` and `PipelineBand.test.tsx` [3]: the toggle goes.
- `frontend/src/styles/global.css` and `frontend/src/pages/pipeline/pipeline.css` [2, 3]: room for the top bar, and the toggle's styles go.
- `frontend/index.html` [3]: the first-paint script understands System.
- `frontend/src/test-setup.ts` [3]: a `matchMedia` stand-in, so tests can change the device's setting.

### Part E: frontend, who added it

- `frontend/src/components/AddedBy.tsx` (new, with test) [1]: shows a name, or "Sample data" when there's none.
- `frontend/src/components/Timeline.tsx` and `Timeline.test.tsx`, `frontend/src/pages/dashboard/RecentActivity.tsx` and `RecentActivity.test.tsx` [1]: who added each activity.
- `frontend/src/pages/organizations/OrganizationPage.tsx`, `contacts/ContactPage.tsx`, `deals/DealPage.tsx`, each with its test [1, 3]: who added the record and who last changed it, in the Details panel. In phase 3 the assertions about the dark-mode toggle in these three tests go.
- `frontend/src/test/appData.ts`, `fixtures.ts`, `dashboard.ts`, `dealPages.tsx`, `contactsorgs.tsx` [1]: the data builders get the two new fields once the types are regenerated.

### Part F: test setup and scripts

- `playwright.config.ts` [1]: the API server starts in test mode.
- `e2e/fixtures.ts` [1, 3]: signs in through the test sign-in route and puts the session where the app looks for it. `getJson` and the settings reset send the token. The fixture still fails on any request off this computer, which is how the tests prove they never touch Supabase.
- `e2e/sign-in.spec.ts` (new) [1], `e2e/who-added.spec.ts` (new) [1], `e2e/search.spec.ts` (new) [2], `e2e/user-menu.spec.ts` (new) [3], `e2e/dark-mode.spec.ts` (delete) [3].
- `e2e/layout.spec.ts` [2]: the top bar fits at 1280 and 1440 pixels.
- `scripts/dev.mjs` [1]: loads `.env` for `npm run dev`, and starts the servers in test mode for `npm run dev:test`, on ports 8200 and 5273 so they never clash with `npm run dev` or the end-to-end tests.
- `scripts/start.mjs` (new) [4]: builds the frontend, then starts the one service.
- `package.json` [1, 4]: `dev:test` [1], `start` [4].

### Part G: deploy, docs and agents

- `render.yaml` (new) [4]: one web service on the free plan. It names the three settings with no values. Health check `/api/health`. It never sets `ACCOUNTABLE_TEST_MODE`.
- `README.md`, `docs/TECH_STACK.md`, `AGENTS.md` [4]: the stack now has Supabase and Render, how to set up `.env`, the two ways to run it and test mode.
- `.claude/agents/ui-check.md` [4]: looks at the test-mode app (`npm run dev:test`, port 5273), signs in with the test account, and never touches Supabase.
- `docs/STATUS.md` [every phase]: updated at the end of each one.

### Added during the build

The independent reviews and the build itself called for work that no part's list names. It is in the spec where it changes what the product does, and `docs/STATUS.md` lists the files in full.

- **Times in UTC:** every stored time is UTC and the API sends it with a `Z`, because a server in one time zone and a browser in another read the same stored time differently. `backend/app/clock.py`, `schemas.py` (`UtcDateTime`), `frontend/src/lib/format.ts` and `LogActivityForm.tsx`, each with its test, plus `backend/tests/test_times.py` and `e2e/time-zones.spec.ts`. See `docs/specs/records.md`.
- **Scripts:** `scripts/load-settings.mjs` (reads `.env` for the scripts that need it), `scripts/wait-for-api.mjs` and `scripts/seed.mjs` (`npm run seed` on either database).
- **Limits that Postgres enforces:** a phone of at most 60 characters, a website of at most 300 and a deal value of at most 2,147,483,647 are refused with a 422 and a message, where SQLite would take anything. `backend/app/schemas.py` and `db.py`. See `docs/specs/organizations.md`, `contacts.md` and `deals.md`.
- **Search and sign-in edges:** a search longer than 120 characters finds nothing, and a sign-in that fails for any other reason than a wrong password or an unreachable service shows "Something went wrong. Try again." See `docs/specs/search.md` and `auth.md`.

### Unchanged on purpose

`.github/workflows/ci.yml` (CI runs `npm run check:quick` in test mode and needs no secrets, and `uv sync --locked` picks up the two new dependencies), `docs/spec.md` and `docs/specs/` (they change only if something below turns out to be wrong), and `course/`.

## Order of work

Each phase ends with `npm run check` passing, `docs/STATUS.md` updated, and a commit for the user to make.

### Agree the interfaces first

Part A writes these down before anyone builds on them, in `auth.py` and `people.py`, in `lib/session.ts`, and in this list. Then B, C, E and F can start at the same time.

- **Backend:** `Person(id, email)`. `current_person` is the dependency that returns it. Every write function in a record module takes `person: Person | None`, and `None` means sample data. `people.py` gives the name, the initials and the author join.
- **API:** `added_by` and `changed_by` are `string | null` on the four records. `GET /api/me` returns `{ id, email, name, initials }`. `GET /api/config` returns `{ mode, supabase_url, publishable_key }`, with the last two `null` in test mode. `POST /api/test-sign-in` takes `{ email, password }` and returns `{ access_token, expires_in }`. The 401 body is `{ "detail": "Sign in to continue." }`.
- **Frontend:** `lib/session.ts` exports `useSession()` (`loading`, `signed-out` or `signed-in`), `signIn`, `signOut`, `getAccessToken` and `SESSION_STORAGE_KEY`. The stored value has `access_token`, `refresh_token` (not in test mode) and `expires_at`. The end-to-end fixture writes a session in that shape.

### Phase 1: sign-in and the database

1. **A:** the settings, `Person`, the two token checkers, the `people` table, migration 0003, the gate in `main.py`, `/api/config`, `/api/me`, `/api/test-sign-in`, and the signed-in test client in `conftest.py`. When this passes its tests, B, C, E and F start on it.
2. **B:** add `added_by` and `changed_by` to the schemas, regenerate the types and tell E they're ready. Then stamp every write, return the names, and adapt the seed command.
3. **C:** the session store, the client changes, the sign-in screen and the gate in `App.tsx`.
4. **E:** `AddedBy`, the timeline, recent activity and the three record pages, once the types are in.
5. **F:** the Playwright server in test mode, the signed-in fixture, `dev:test`, `dev.mjs` and the two new end-to-end files.
6. **Done when:**
   - `npm run check` passes with and without `.env`.
   - Signed out, every page shows the sign-in screen and every API route except `health` and `config` answers 401 (success criterion 2).
   - Signed in, everything works as before and shows who added each record (criterion 3).
   - By hand, `npm run dev` against Supabase works: the first start creates the tables and the sample data in your project, and you can sign in as the user you added there. Supabase's security advisor, through the read-only Supabase MCP, reports no table without row-level security.

### Phase 2: search

1. **B:** `search.py`, its router, the result models, the tests, and regenerate the types.
2. **A:** register the search router in `main.py` once B's router exists, and replace SQLite's `lower` in `db.py`.
3. **D:** the top bar and `AppShell` first, then `SearchBox` and `api/search.ts`. The top bar leaves room at its right for the menu.
4. **F:** `search.spec.ts` and the layout check.
5. **Done when:** typing part of a name, in any case, finds an organization, a contact and a deal, and a result opens its page (criterion 4). The tables' and the Pipeline's filter boxes still work as before.

### Phase 3: the user menu

1. **A:** migration 0004, the per-person `settings`, its router, and the tests.
2. **B:** the theme becomes `light`, `dark` or `system` in the schemas, and regenerate the types.
3. **D:** `theme.ts` with System, `settings.ts`, `UserMenu`, the top bar's right side, `index.html` and `test-setup.ts`. Then remove the toggle from `PageHeader` and `PipelineBand`, delete `ThemeToggle`, and tidy the styles.
4. **C** and **E:** take out the assertions about the toggle in `App.test.tsx` and the three record page tests.
5. **F:** `user-menu.spec.ts` replaces `dark-mode.spec.ts`, and the fixture's reset goes through the signed-in token.
6. **Done when:** the menu holds the theme and Sign out, a choice is remembered for that person only, and System follows the device live (criterion 5).

### Phase 4: serve the built app and deploy

1. **A:** serve the built frontend from `main.py`, with the tests.
2. **F:** `scripts/start.mjs` and `npm start`.
3. **G:** `render.yaml`, the docs and the `ui-check` agent.
4. **Done when:** `npm start` runs the built app on this computer, signed in against Supabase, the way Render runs it (criterion 6). The Render service is created from the blueprint with the three settings entered by hand in Render, and its onrender.com address shows the sign-in screen. The reviewer then reviews the branch (`docs/REVIEW.md`).

## Risks

- **A migration that works on SQLite may not on Postgres.** The unit tests only use SQLite. Mitigation: the first hands-on run applies every migration to the real Supabase database. Alembic runs Postgres changes in one transaction, so a failure leaves nothing half-made. The row-level security helper has its own test, and the security advisor checks the result.
- **The Supabase project may use the old shared-secret signing, so no signing keys are published.** Then every sign-in fails with 401. Mitigation: before phase 1's hands-on, check in Supabase (Settings, JWT Keys) that the project signs with asymmetric keys, and switch it over if not. The check accepts RS256 and ES256, since a project can use either, and logs "no signing keys" with no values when the key list is empty.
- **Tables in the public schema are open to the publishable key unless row-level security is on.** Mitigation: it's switched on for every table in the migrations, tested with a stand-in connection, and checked by the advisor.
- **Test mode is a way in without a real password.** Mitigation: it can only start from `ACCOUNTABLE_TEST_MODE`, which `render.yaml` never sets. The app refuses to start in it on Render. `/api/test-sign-in` doesn't exist outside it, and its secret is random per start. Tests cover each of these.
- **A later route could be added without the gate.** Mitigation: `test_gate.py` walks every route the app has and fails for any that answers without a token and isn't on the short list of open ones.
- **A removed person keeps access until their token runs out,** up to an hour. This is the choice the spec makes. It's recorded in `docs/specs/auth.md`.
- **Two browser tabs can use the same refresh token and sign each other out.** Mitigation: renewing takes a browser lock and re-reads the stored session first, and the session tests cover two renewals at once.
- **The first request from a new person could try to add them twice.** Mitigation: the code reads, then adds, and treats a duplicate as success. A test covers it.
- **A TLS-inspecting proxy breaks Python's HTTPS.** This happens on this computer (Cloudflare WARP), and `SSL_CERT_FILE` in `~/.zshrc` fixes it. The server fetches Supabase's keys over HTTPS, so anyone on such a network needs the same fix. `docs/specs/deployment.md` doesn't mention it, so the README gets a line.
- **Render's Python image may not have `npm`.** Render's docs don't say. Mitigation: the first deploy tests it. If it fails, the fallback is a `Dockerfile` with a Node build stage and `runtime: docker` in `render.yaml`, which would add one file to Part G. `.python-version` already pins Python 3.12 for Render.
- **The top bar moves everything down.** The layout tests and the Pipeline board's height may need small changes. Mitigation: phase 2 runs `layout.spec.ts` and the speed test straight away.
- **Free plans are slow after a pause.** Render's free service sleeps and Supabase pauses an idle project. Nothing in the code fixes that. The first request after a break is slow, and `docs/specs/quality.md` says so.
- **Unit tests must stay under a second each, even on a slow CI machine.** Mitigation: one signing key is made per test session and the checker takes its keys directly, so no test creates keys, waits on the network or migrates a database of its own.

## Proof

Every test runs in test mode and never touches Supabase, with or without `.env`. `npm run check` runs them all, and the unit test coverage stays at 80% or more.

### Backend unit tests (pytest)

- `test_config.py`: the Supabase mode needs the three settings and names the one that's missing without printing a value. Test mode ignores them. Test mode refuses to start when `RENDER` is set. The database URL is made ready for the driver.
- `test_auth.py`: a good token gives the person. A missing, malformed, expired, wrongly signed, wrong-issuer or wrong-audience token, or one with no subject, is refused with 401. The person comes from the token alone, so a body or query that names someone else changes nothing. The test sign-in works with the test account only, and its route doesn't exist outside test mode.
- `test_gate.py`: every route except `health`, `config` and the test sign-in answers 401 with no token. The interactive docs aren't served in Supabase mode.
- `test_people.py`: names and initials for plain, dotted, underscored, dashed, digit, plus-tagged and empty-after-cleaning emails. A person is remembered once, their email is updated when it changes, and a repeat is harmless.
- `test_migrations.py`: the migrations match `db.py` and migrating twice changes nothing. `people` is in the table list. The row-level security helper runs one statement per table on a Postgres stand-in and none on SQLite. A database upgraded from 0002 with data keeps every row, with no author.
- `test_authors.py`: creating sets both people. Editing changes only the last-changed person. A move or stage change on a deal does. The stage-change entry is added by the person who moved the deal. Moving a deal to Won makes its contact's last change that person's. A delete side effect doesn't count, and renumbering other cards doesn't. Sample data has no author.
- `test_search.py`: part of a name in any case finds each kind. At most 5 per kind. Names starting with the search come first. `%` and `_` are plain characters. An empty search returns nothing. Accented capitals match on SQLite as on Postgres.
- `test_settings.py`: each person has their own theme. Light is the default, System is accepted, anything else is refused, and one person's change never shows for another.
- `test_seed.py`: records from the seed have no author. Reset leaves `people` and `settings` alone. A Supabase target asks first and does nothing unless the answer is "yes". A SQLite file doesn't ask.
- `test_static.py`: with a built frontend, `/` and `/deals/12` return the app, a file under `assets/` is served, and an unknown `/api/...` address returns a 404 with a `detail`. With no build, nothing is served.
- The existing tests pass through the signed-in `client`, and `test_openapi.py` fails if the generated types are stale.

### Frontend unit tests (Vitest)

- `lib/session.test.ts`: signing in stores the session, a wrong password and an unreachable service give their own messages, the session is renewed before it runs out, an expired stored session is renewed on start, a failed renewal signs out, two renewals at once use one refresh token, signing out clears storage, and test mode signs in through the backend.
- `api/client.test.ts`: the token is sent, a 401 ends the session, and other errors are as before.
- `api/auth.test.tsx`, `pages/sign-in/SignInPage.test.tsx` (labels, Enter submits, empty-field messages, the wrong-password and unreachable messages, "Signing in…", no sign-up or reset link), and `App.test.tsx` (signed out: the sign-in screen at any address and no API requests; signed in: the routes; landing on the asked address).
- `components/SearchBox.test.tsx` and `api/search.test.tsx` (grouped results, no match, arrow keys and Enter, Escape, how many results are announced), `TopBar.test.tsx`, `AppShell.test.tsx`.
- `components/UserMenu.test.tsx` (name and email, the three choices with a check on the current one, Sign out, keyboard use, focus returns), `lib/theme.test.ts` (choice and mode apart, System follows a changed device setting, first paint), `api/settings.test.tsx` (saves, and rolls back on failure with a message).
- `components/AddedBy.test.tsx`, `Timeline.test.tsx`, `RecentActivity.test.tsx` and the three record page tests (a name, "Sample data", added and last changed).
- `PageHeader.test.tsx` and `PipelineBand.test.tsx`: no toggle. `tokens.test.ts` still passes, since no new colour is added.

### End-to-end tests (Playwright, in test mode)

- `sign-in.spec.ts`: signed out shows the sign-in screen at `/`, `/pipeline` and `/deals/1`. A wrong password shows its message. The right one lands on the asked page. A refresh keeps the session. The API answers 401 without a token. After phase 3, signing out returns to the sign-in screen.
- `who-added.spec.ts`: sample records show "Sample data". A record added in the browser shows the test person's name, and an edit updates who last changed it. A logged activity shows its author.
- `search.spec.ts`: part of a name in another case finds an organization, a contact and a deal, and each opens its page. Arrow keys and Enter work. A search with no match says so. The tables' own filters are unchanged.
- `user-menu.spec.ts`: the menu opens with the name and email. Light, Dark and System each apply, and the choice survives a reload and is held on the backend for that person. System follows `emulateMedia` live. A failed save goes back. The top bar is on every page, including a record that's loading and one that doesn't exist, and no header has a toggle. Sign out works.
- `layout.spec.ts`: the top bar fits at 1280 and 1440 pixels with no sideways scroll.
- All 42 existing end-to-end tests pass through the signed-in fixture, which still fails on any browser console error and on any request off this computer.

### By hand

- `npm run dev` against Supabase: sign in as the user added there, use every screen, check that "who added it" shows your name, and sign out. Check Supabase's security advisor through the read-only MCP.
- `npm start`: the built app runs the way Render runs it, signed in against Supabase (criterion 6).
- The Render service shows the sign-in screen at its onrender.com address.
- `npm run dev:test`, then ask `ui-check` to look at every page in light and dark mode.
- Ask `reviewer` to review the branch against `docs/REVIEW.md` before the merge.
