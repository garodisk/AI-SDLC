# Status

The MVP, dark mode and the subagents are built and merged into `main`. Working on multi-user on the `multi-user` branch: all four phases are built (sign-in and the database, search, the user menu, and serving the built app with its Render files), and the independent review's findings are fixed. Both independent reviews' findings are fixed (see [Second review](#second-review-reviewer-against-main)). Nothing has run on Render and `npm start` has not been run against Supabase. What is committed or merged is in `git log`, not here.

- **Plan:** done. The MVP's intent (now `docs/changes/mvp/intent.md`) was updated after an interview, adding the business behind the sample data, what deleting each record does to linked records, stage probabilities, what moving a deal to Won or Lost changes, which timelines show which activities, the dashboard's 12-month window, sample data size and relative dates, Chrome at 1280px and wider, and success criteria for speed, keyboard use, contrast and daily use.
- **Design:** `docs/spec.md` written: requirements, screens, look and feel, sample data and technical design, with 11 concerns at the top, all agreed as proposed. `docs/TECH_STACK.md` now names the frontend libraries, the bundled fonts and Chrome as the supported browser.
- **Design, mockups:** three directions in `docs/mockups/`, each an HTML file with a dashboard and a pipeline screenshot: `1-midnight-rail`, `2-ledger` and `3-colour-band`. They share their sample figures through `shared.js`.
- **Design, chosen:** mockup 1's dashboard and shell with mockup 3's pipeline, full width, with no sideways scrolling. It's drawn in `docs/mockups/4-chosen.html` and recorded in `docs/spec.md` under "Chosen design".
- **Build, plan:** the MVP's plan (now `docs/changes/mvp/plan.md`) written, covering files that change, the order of work in 8 phases, risks, and proof (pytest, Vitest and Playwright tests mapped to the success criteria). No code yet.
- **Build, plan revised:** the backend keeps one module per kind of record, with routers that only handle HTTP. `stages.py` and `pipeline.py` replace `rules.py`, `positions.py` and `queries.py`. Alembic migrations start from day one. The frontend's API types are generated from the server's OpenAPI description, and the frontend has one API file per area.
- **Build:** the MVP is built, following its plan phase by phase. Every test in the plan's Proof section is written and passing.
- **Review:** reviewed against `docs/REVIEW.md`, and every finding fixed (see [Review findings](#review-findings-23-dec-2026-all-fixed)). 100 backend tests (pytest), 44 frontend tests (Vitest) and 33 end-to-end tests (Playwright in Chrome) pass.
- **Harness, docs reorganized:** the MVP's `intent.md` and `plan.md` moved to `docs/changes/mvp/`. `docs/spec.md` now describes the whole product as it stands today, with the problem statement, the agreed concerns folded in as rules, and the API as built. `AGENTS.md` says to read `docs/spec.md` first and only the current change's folder in `docs/changes/<branch name>/`. `docs/REVIEW.md` flags code that `docs/spec.md` doesn't describe.
- **Harness, coding standards:** `docs/STANDARDS.md` says how code is written here. `AGENTS.md` points to it, and `docs/REVIEW.md` checks every change against it.
- **Harness, checks:** `npm run check` runs Prettier and ESLint (typescript-eslint, React Hooks and jsx-a11y recommended rules) for the frontend, `ruff format` and `ruff check` for the backend, a complexity of at most 15 per function (ESLint's `complexity`, ruff's C901), `tsc` and `ty`, gitleaks over the files and the history (the git-ignored `.env` is allowed), and `npm test` with unit test coverage of at least 80%. `npm run check:quick` skips the end-to-end tests and `npm run format` fixes the formatting. No rule was weakened and no check is suppressed.
- **Harness, what the checks found, all fixed:**
  - Backend: `seed.fill` had a complexity of 24, so it's now a class with one short method per step, and the sample data is byte-for-byte unchanged. The dashboard's monthly figures are typed. A new `db.inserted_id` replaces five unchecked `inserted_primary_key[0]` reads. Unsorted imports, an unused import, two unused `noqa` comments and nested `with` statements are cleaned up.
  - Frontend: `ContactForm` (20) and `DealForm` (28) were over the complexity limit and are split. The four `autoFocus` props are gone, and a dialog's first field still gets focus through `FormDialog`. The combobox has the ARIA attributes it needs. `useReturnFocus` no longer reads a ref while rendering. `Board` no longer sets state in an effect, and its two `eslint-disable` comments (here and in `DataTable`) are gone. `DealCard` is semantically correct. `DealForm` uses `useWatch` in place of `watch()`.
  - Frontend unit test coverage went from 33% to 99.7% (statements), with 605 tests in place of 44. The backend is at 99%. All 33 end-to-end tests still pass.
- **Harness, hooks:** three hooks keep the checks from being skipped.
  - **Git pre-commit (lefthook):** formats the staged files and re-stages them, then lints them, type checks and runs gitleaks on the staged changes. It runs only the jobs for the kinds of file staged, so it takes about 4 seconds for code and a quarter of a second for docs, and it leaves the tests to `npm run check`. `npm install` sets it up through `scripts/install-hooks.mjs`, which does nothing when there's no git repository.
  - **Claude Code Stop hook:** runs `npm run check:quick` at the end of a turn. A failure is sent back to the agent once, and the next stop is allowed, so it can't loop.
  - **Claude Code PreToolUse hook:** blocks the edit tools, and shell commands that write to a file, for `.env` and `.env.*` other than `.env.example`. It is best effort for the shell: a script that opens the file itself would get past it.
- **Harness, CI:** `.github/workflows/ci.yml` has one job, `check`, on every push to any branch. It installs gitleaks (version and checksum pinned) and scans the files and the full history first, then sets up Node, uv (`astral-sh/setup-uv` at its full version, the latest uv) and runs `npm run check` in the runner's own Chrome. On a failure it uploads the Playwright report (`playwright-report/`, written when `CI` is set). It uses no secrets. The first run failed on an end-to-end test that was flaky (the toast's hidden screen-reader text made `getByText` match twice), and a unit test that waited for a toast button too early was made safe. Both are fixed, and the run on the fixed commit passed in about 3.5 minutes. (Changed later on the `subagents` branch: CI now runs `npm run check:quick` and leaves out the end-to-end tests and the report upload. See "Subagents".)
- **Harness, improvement step:** `docs/IMPROVE.md` is the step to follow at Deploy, after the review fixes and before the merge. It looks back at what went wrong, turns a mistake made twice into a rule or a check, removes what is out of date and improves itself. `AGENTS.md` points to it.
- **Harness, make-it-fail:** a throwaway branch tested the secret checks. A commented-out `const apiKey = "…"` of 32 made-up characters in `frontend/src/main.tsx` was found by gitleaks (rule `generic-api-key`) in the Stop hook's `check:quick`, and the pre-commit hook refused to commit it, leaving `HEAD` unchanged. The key was never committed or pushed, and the branch is deleted.
- **Dark mode:** built on the `dark-mode` branch (see [Dark mode](#dark-mode-branch-dark-mode)).
- **Next:** the Test stage. Walk through it in Chrome as a salesperson would (success criterion 8), and judge whether you'd use it every day (criterion 11).

## Dark mode (branch `dark-mode`)

Built following `docs/changes/dark-mode/plan.md`, phase by phase. `npm run check` passes: 115 backend tests (pytest), 737 frontend tests (Vitest, 99.6% statement coverage) and 42 end-to-end tests (Playwright in Chrome), 9 of them new in `e2e/dark-mode.spec.ts`.

- **What it does:** a toggle at the top right of every page (in the page header, and in the pipeline's band), labelled "Dark mode", with a sun in light and a moon in dark. Light is the default. The choice is saved on the backend (`GET` and `PUT /api/settings`, a `settings` table, migration `0002`), so another browser on the same computer opens in the same mode. The browser also keeps a copy so the first paint is right, and the backend wins once it answers. If a save fails, the page goes back to the mode it had and a message says so.
- **Colours:** all in `frontend/src/styles/tokens.css`. The `[data-theme='dark']` block overrides only what differs from light. Stage colours, the charts and the KPI tiles take their colours from the tokens, so nothing is set per screen.
- **Tests that guard the rules:** `tokens.test.ts` reads the token file and checks every dark text pairing for AA (4.5:1), every bar and dot for 3:1 against the panel, and that no hex colour sits outside `tokens.css`.
- **Screenshots:** the dashboard and the pipeline in both modes, in `docs/changes/dark-mode/` (`dashboard-light.png`, `dashboard-dark.png`, `pipeline-light.png`, `pipeline-dark.png`).
- **Light mode unchanged:** compared with the code before the change, in Chrome at 1440px, on the same data. The only differences are the toggle and the button that moved left to make room for it. On the three table pages, Chrome also blends the translucent active-link highlight in the sidebar one level differently in the blue channel (1 of 255) once the toggle is on the page. It disappears when the toggle is hidden.

Changes from the plan:

- **Where the stored mode loads:** `main.tsx` only starts the page in the cached mode. The backend's mode is applied by `useStoredTheme()`, called at the top of `App`, so it also picks up a change made in another browser when the window regains focus.
- **Validation:** the theme is checked by the request schema (`light` or `dark`), as stages and statuses are, so a bad value gets a 422 with no code in `settings.py` or the router for it.
- **Default row:** the migration adds `theme = light`, and `settings.py` reads light when no row exists. `seed.py` is unchanged, and `npm run seed` leaves the saved mode alone.
- **Dark values the spec didn't have:** pipeline cards (`#0C2A36`), a raised surface for menus and lists (`#0E2E3B`), fields, lines and row hover. Added to the spec's dark table.
- **Negotiation's fill:** Midnight is nearly invisible on the near-black panel, so as a bar or a dot it's lightened to `#4F7F8F`. The spec says so. The other brand fills are unchanged.
- **Text on strong fills:** white on the lightened Raspberry or Sea Green fails AA, so the delete button, the Late tag, the overdue badge, error toasts and a ticked box use dark text (`#04232E`) in dark mode.
- **Sidebar and band:** they take the panel colour in dark, so they stay the darkest surfaces. Tooltips, toasts and chart tooltips stay Midnight, which is lighter than the panels under them.
- **Pages with nothing to show:** a record page that is loading or can't find its record, and the "That page doesn't exist." page, also have the toggle, on its own in a header with no title. `PageHeader`'s title is optional for this. The review of the branch found them without one.
- **Extra files:** `tokens.test.ts`, and a line in the e2e fixture that puts the stored mode back to light before each test, since the reset command leaves it alone. `test_seed.py` now compares the four record tables, not every table, since `settings` has no `id` and isn't sample data.

## Subagents (branch `subagents`)

Two project subagents in `.claude/agents/`, both on Sonnet. Neither changes any code.

- **reviewer:** reviews the changes on a branch against `docs/REVIEW.md` and reports findings by severity, Important first, then at most five nits. It reads the branch's commits, its uncommitted changes and its new files, along with `AGENTS.md`, the spec, `docs/STANDARDS.md` and the change's folder in `docs/changes/`. Its tools are Read, Grep, Glob and Bash. A PreToolUse hook in its file (`.claude/hooks/reviewer-read-only.mjs`, tested in `reviewer-read-only.test.mjs`) lets its Bash run only commands that read, such as `git diff`, `git log`, `git show`, `git grep` and `grep`. It blocks everything else, redirects to a file, command substitution, options that write a file or run a program, and `.env`. It doesn't run the tests or `npm run check`, and its report says so.
- **ui-check:** checks the running app (`http://localhost:5173`) with the Playwright MCP server. It opens the five pages, a record page of each kind, the two "not found" pages and two dialogs, in light and dark mode, plus the five pages at 1280px. It checks each against the brand skill and `docs/spec.md`, and reports what is broken or off-brand. Its screenshots go in `.playwright-mcp/`, which git ignores. It has no tool that edits files, only the Playwright tools it needs, and it's told to look and not to save anything in the app. It puts the saved light or dark mode back as it found it.
- **Not tried yet:** the files were written mid-session and this session didn't load them, so neither agent has run. The hook's command was run by hand with the JSON Claude Code sends, and it blocked `touch`, `git commit` and `cat .env` and allowed `git diff main...HEAD | head -5`. Next: restart Claude Code, then ask ui-check to look at the dashboard and the pipeline, and reviewer to review a commit.

### Quicker CI

The end-to-end tests took most of each CI run, so CI now leaves them out. They still run on the developer's computer in `npm run check`.

- **`.github/workflows/ci.yml`:** the step runs `npm run check:quick` in place of `npm run check`. That is every check except the end-to-end tests: Prettier, ESLint, ruff, `tsc`, `ty`, gitleaks, and the pytest and Vitest suites with their 80% coverage. The step that uploaded the Playwright report is gone, since only the end-to-end tests wrote it. The gitleaks install and scan, Node, uv, `npm ci` and `uv sync` stay, because `check:quick` needs them. Nothing installed Playwright's Chromium, since the tests used the runner's own Chrome.
- **`playwright.config.ts`:** the HTML reporter that was switched on when `CI` is set is gone, with its comment, since nothing uses the report now. The list reporter is unchanged.
- **Docs:** `docs/TECH_STACK.md` describes CI as it is now, and `AGENTS.md` says that `npm run check` on your computer is the only run of the end-to-end tests. `docs/spec.md` doesn't describe CI, so it is unchanged.
- **A flaky test, fixed:** one run of `npm run check` failed `e2e/contacts.spec.ts` ("search, sort, edit and delete a contact"). `firstCellTexts` reads the table without waiting, so straight after `page.goto` it could see no rows yet. The sort check passed on the empty list and the next line compared against `undefined`. The test now waits for the first row before it reads the names. The race was already in the MVP's test, and it matters more now that the end-to-end tests run only on the developer's computer. It passed 15 times out of 15 on its own before the fix, so it can't be reproduced on demand, and the fix rests on the cause, not on a failing test turning green.
- **Proof:** `npm run check` passes locally after the fix. The new CI run is not seen yet: it starts when the branch is pushed.

## Multi-user (branch `multi-user`)

Sign-in, search and a user menu, on Supabase, built in four phases following `docs/changes/multi-user/plan.md`. Phase 1, sign-in and the database, is built (see [Phase 1](#phase-1-sign-in-and-the-database)), and so are Phase 2, search (see [Phase 2](#phase-2-search)), Phase 3, the user menu (see [Phase 3](#phase-3-the-user-menu)), and Phase 4, serving the built app and the files to deploy it to Render (see [Phase 4](#phase-4-serve-the-built-app-and-deploy)). The independent review is done and its findings are fixed (see [Review](#review-independent-reviewer-against-docsreviewmd)). The service has not been created on Render and `npm start` has not been run against Supabase.

- **Intent:** `docs/changes/multi-user/intent.md` is written. Three answers were added: the theme is saved per user on the backend, the top-bar search is a global search that leaves the tables' and the Pipeline's filter boxes as they are, and a person is shown by a name made from their email.
- **Supabase:** `.env` is set up and `uv run course/check_supabase.py` ends with "All good". The Supabase MCP server is connected read-only, for this folder only.
- **The spec, split by area:** `docs/spec.md` is now a short summary of the product with an index, and the detail is in 14 files in `docs/specs/` (platform, records, organizations, contacts, deals, activities, pipeline, dashboard, app-shell, tables-and-forms, look-and-feel, sample-data, technical-design and quality). Each part was copied over by line, so what the spec says is unchanged. Only the headings moved up a level, and the two links between sections now point across files. `AGENTS.md` now says to read `docs/spec.md`, then only the area files a change touches, and to keep every spec file a change affects up to date in the same change. `docs/REVIEW.md`'s two spec checks cover the area files. No code changed.
- **The spec, with the change:** `docs/spec.md` and the area files now describe the product as it will be once `multi-user` is merged. Three area files are new: `auth.md` (who can sign in, the sign-in screen, the session, what the API refuses, people's names and test mode), `search.md` and `deployment.md` (the settings, Render and the database). The others changed where the product does: `platform`, `records` (who added and last changed a record), `organizations`, `contacts`, `deals`, `activities`, `dashboard`, `pipeline`, `app-shell` (a top bar with the search and the user menu replaces the dark-mode toggle), `tables-and-forms`, `look-and-feel`, `sample-data`, `technical-design` (the API, the data, Postgres) and `quality`. No code changed, and `docs/mockups/` is as it was. The concerns raised are for the plan to settle.
- **Plan:** `docs/changes/multi-user/plan.md` is written, in four phases: sign-in and the database, search, the user menu, then serving the built app and deploying it to Render (success criterion 6 needs it). Its files are in seven parts, each file in one part only, so different agents can build them side by side: backend identity and database, backend records and search, frontend sign-in and session, frontend top bar and menu, frontend "who added it", test setup and scripts, and deploy and docs. It adds two backend dependencies, `psycopg[binary]` and `pyjwt[crypto]`, and none for the frontend. The plan's Risks and the Proof list the unit and end-to-end tests.
- **Agent files:** `.claude/agents/ui-check.md` and `.claude/agents/reviewer.md` read `docs/spec.md` for the screens and the spec, and both should go through the area files: `ui-check` was fixed in Phase 4 and `reviewer.md` in the review (below). The comments in `frontend/src/styles/tokens.css` and `tokens.test.ts` that named `docs/spec.md` for the colour rules now name `docs/specs/look-and-feel.md`.

### Phase 1: sign-in and the database

Built. `npm run check` passes, run with `.env` present: all 9 checks, 308 backend tests (pytest, 99.44% coverage), 827 frontend tests in 62 files (Vitest, 98.74% statement coverage) and 54 end-to-end tests (Playwright in Chrome), gitleaks clean. The 54 are the 42 existing tests, now through a signed-in fixture, plus the new `sign-in.spec.ts` and `who-added.spec.ts`.

- **Settings and test mode:** `config.py` has two modes. Supabase mode reads the three settings. Test mode (`ACCOUNTABLE_TEST_MODE=1`) uses a SQLite file and refuses to start when `RENDER` is set.
- **Who is signed in:** `auth.py` has `Person`, `current_person`, a Supabase checker for RS256 and ES256 signing keys, and a self-signed checker for test mode. `people.py` makes names and initials from an email, remembers people and joins each record to its authors. An unreachable key endpoint gives a 503, not a 401.
- **The gate:** every route except `/api/health` and `/api/config` answers 401 `{"detail":"Sign in to continue."}`. New: `GET /api/config`, `GET /api/me` and `POST /api/test-sign-in` (test mode only). `/docs` and `/openapi.json` exist only in test mode.
- **The database:** migration `0003` adds the `people` table and `created_by` and `updated_by` on the four record tables. `rls.py` turns on row-level security for every table on Postgres, `alembic_version` included.
- **Who added it:** every write stamps `created_by` and `updated_by`, and every read returns `added_by` and `changed_by` as names (`null` is sample data). `seed.py` takes its database from the settings. On a database that isn't test mode's it names the database and goes on only if you type exactly `yes`. `--db PATH` still resets a SQLite file without asking. `people` and `settings` are left alone.
- **Frontend:** `lib/session.ts` keeps the session in `accountable-session` (`expires_at` in seconds). `getAccessToken()` is synchronous, so a `fetch` still starts in the same tick, and `renewIfDue()` renews under a browser lock. Sign-out uses `scope=local`. The API client sends the token, and a 401 ends the session. New: `api/auth.ts`, the sign-in screen and the gate in `App.tsx`. `AddedBy` and `RecordAuthors` show who added each activity and each record, and "Sample data" when there is no one.
- **Tests and scripts:** Playwright's API server starts in test mode with the Supabase settings blanked and `UV_NO_ENV_FILE=1`. `npm run dev:test` runs test mode on ports 8200 and 5273 with `data/dev-test.db`. `npm run dev` loads `.env` if there is one, and `scripts/seed.mjs` does the same for `npm run seed`. Only those two scripts read `.env`.

Changes from the plan:

- **Files the plan didn't list:** `backend/app/openapi.py`, `backend/app/dashboard.py` (`routers/dashboard.py` needed no change), `frontend/src/api/contacts.test.tsx`, `organizations.test.tsx`, `frontend/src/pages/deals/dealContacts.test.ts`, `frontend/src/main.test.tsx` and `scripts/seed.mjs`. A one-line sign-in fix went into `backend/tests/test_settings.py`, and `e2e/dark-mode.spec.ts` was edited early (a signed-in second browser, and `localStorage.removeItem('accountable-theme')` in place of `clear()`). The plan has Part A write the interfaces down in `lib/session.ts`, but it is Part C's file, so Part C wrote the frontend half.
- **Postgres fixes found by reading, with nothing run on Postgres:** the dashboard's `strftime` became `extract`, and `value × probability` is cast to BigInteger, since it overflowed int4. Validation now matches the columns: a phone is at most 60 characters, a website at most 300 counting `https://`, and a deal's value at most 2,147,483,647. Each is a 422 now, where SQLite took them and Postgres would have failed with a 500.
- **Behaviour changes:** creating a deal straight into Won only touches a contact who isn't a customer yet. Dropping a card within its own column counts as a change to that deal and bumps its `updated_at`.
- **Extras:** a request renews the token first if it is about to run out, and a dropped connection or a 5xx or 429 is retried in 30 seconds while the token still works. The Email field has no autofocus, since the spec doesn't ask for it.

Not verified when Phase 1 was built (the migrations have since run on the real database, see Phase 3):

- **Nothing had run against real Supabase or Postgres.** Migrations `0001` to `0003` had never run on Postgres. No one had looked at the sign-in screen in a browser, or in dark mode: `ui-check` comes later.
- **`.env` absent:** `npm run check` was not run without `.env`, which the plan's done-when asks for. The tests and the check never read it.
- **By hand, still to do:** in Supabase, check that Settings, JWT Keys uses asymmetric keys, and add a user under Authentication, Users. Run `npm run dev`, whose first start creates the tables and sample data in the project. Then run Supabase's security advisor through the read-only Supabase MCP, which should report no table without row-level security.
- **Known differences on Postgres, left alone:** `ORDER BY lower(name)` may sort punctuation differently, a reset doesn't restart the id counters, and a `\u0000` in text would give a 500. `rls.py` also turns on row-level security for `alembic_version`, which works only if the app's role owns the tables, as Supabase's `postgres` role does.
- **Docs:** "Running it", "What's done", the README's "Running Accountable" section, `docs/TECH_STACK.md`, `AGENTS.md`, `.claude/agents/ui-check.md` and `render.yaml` were written after Phase 3, from the spec. `.claude/agents/reviewer.md` still named `docs/spec.md` alone, which is now the index to the area files, until the review (below).

### Phase 2: search

Built. `npm run check` passes, with all 9 checks and gitleaks clean afterwards: 339 backend tests (pytest, 99.46% coverage), 862 frontend tests in 65 files (Vitest, 98.82% statement coverage) and 63 end-to-end tests (Playwright in Chrome).

- **The API:** `GET /api/search?q=` (operation id `search_records`) sits behind the sign-in gate and returns `SearchResults{organizations, contacts, deals}`, at most 5 of each kind. Names that start with the text come first, then names that contain it, and case doesn't matter. `%`, `_` and `!` in the text match as themselves. A blank query, or one over 120 characters, returns three empty lists. New: `backend/app/search.py`, `backend/app/routers/search.py` and `backend/tests/test_search.py` (28 tests). `schemas.py` has the result models and `NAME_MAX_LENGTH`, and the types are regenerated.
- **Case on SQLite:** `db.python_lower`, set up in `db._prepare_sqlite_connection`, replaces SQLite's `lower`, so names with letters outside ASCII match the same way as on Postgres. `test_migrations.py` has 3 new tests for it.
- **The top bar:** `TopBar.tsx` (with `topbar.css`) holds the search box, and the user menu joins it in Phase 3. `AppShell.tsx`, `global.css` and `pipeline.css` make room for it (64px in all) through the variables `--top-bar-height`, `--top-bar-gap` and `--top-bar-space`.
- **The search box:** `SearchBox.tsx` is an input with the role combobox, labelled "Search all records", in a `role="search"` region. Results are in a listbox called "Search results", grouped by kind. `api/search.ts` holds the query, keyed `['search', term]`. Typing waits 200 ms. The arrow keys move through the results and wrap around, and Enter opens the highlighted one but does nothing until an arrow key has been pressed. Escape closes the list and keeps the text. With no match it says `No matches for “acme”`, and a hidden status line announces "N results".
- **End to end:** `e2e/search.spec.ts` has 7 tests, and `layout.spec.ts` has 2 new top-bar tests. The height bound in `dark-mode.spec.ts` now allows the 64px top bar. It was adapted, not loosened, and the file is deleted in Phase 3.

Not verified:

- **Postgres:** the search SQL was read and compiled, never run against Supabase. Known differences, left alone: `ORDER BY lower(name)` follows the database's collation, a reset doesn't restart the id counters, and a `\u0000` in the text gives a 500.
- **A person has not looked at the top bar or the results list** in a browser, in light or dark mode. `ui-check` comes later.
- **A slow test to watch:** the new layout tests took 15 to 18 seconds under load against a 30 second timeout. They should be split per page only if they ever time out.

### Phase 3: the user menu

Built. `npm run check` passes, with all 9 checks and gitleaks clean afterwards: 354 backend tests (pytest, 99.47% coverage), 912 frontend tests in 65 files (Vitest, 98.92% statement coverage) and 69 end-to-end tests (Playwright in Chrome).

- **The theme choice:** `Theme` is `light | dark | system` in `schemas.py`, and the generated types are regenerated. Part B's step ran before Part A's, the reverse of the plan's order, because Part A's tests need `system` accepted.
- **Settings per person:** migration `0004_settings_per_person.py` makes `settings` one row per person and preference: `person_id` (a foreign key to `people.id`), `key` and `value`, with a composite primary key and row-level security on. `settings.py` and `routers/settings.py` work for the signed-in person. Light is the default, System is accepted, anything else is a 422, and one person's change never shows for another. A save is an update, then an insert inside a savepoint, then a retry of the update on a duplicate key, so two requests from one person can't fail each other. The downgrade restores the old shape and the one shared `theme = light` row. There are 15 new backend tests.
- **A decision:** `{"theme": null}` counts as "not given" and changes nothing. It isn't refused.
- **The frontend:** `lib/theme.ts` keeps the choice (`light`, `dark` or `system`) apart from the mode now showing (`data-theme`, always `light` or `dark`). System follows the device's setting live, and the browser keeps the choice in `accountable-theme` for the first paint. `api/settings.ts` loads and saves the person's own choice, applies it at once, and rolls back with the toast `Couldn't save your choice: <message>` if the save fails.
- **The user menu:** `UserMenu.tsx` is a 40px button with the person's initials ("User menu") and a menu with their name and email, Light, Dark and System as radio items with a check, and Sign out. The keyboard works, and focus returns to the button. `TopBar.tsx` has it on the right. The first-paint script in `index.html` understands System, and `test-setup.ts` has a `matchMedia` stand-in that a test drives with `setDeviceDark`.
- **The toggle is gone:** `ThemeToggle.tsx` and its test are deleted, `PageHeader`, `PipelineBand` and the styles are tidied, and the toggle assertions are out of `App.test.tsx` and the three record page tests. Part D did all of that in one pass, a relaxation of file ownership for this step.
- **End to end:** `e2e/user-menu.spec.ts` has 14 tests, and `e2e/dark-mode.spec.ts` is deleted with all nine of its tests ported into it, the toggle replaced by the user menu. `e2e/sign-in.spec.ts` has the sign-out step. `e2e/fixtures.ts` changed only in a comment, since its reset already goes through the signed-in token.

What happened to the real database: the running `npm run dev` reloaded when the `0004` file was written and applied the migration to the real Supabase database, which no one ran by hand. Read-only queries afterwards showed `alembic_version` at `0004`, and `settings` with the columns `person_id`, `key`, `value`, `created_at` and `updated_at`, holding no rows, with row-level security on. The one shared theme row is gone, as the plan intended, so everyone starts in Light until they choose.

Not verified:

- **The settings routes on Postgres:** only the migration has run there. The routes never have.
- **The menu in the user's own browser against Supabase:** Part D checked it in real Chrome in test mode only. Signing out of a Supabase session through the menu has not been tried by a person.
- **Two different people with different themes:** covered by backend tests only. The end-to-end tests have one test account.

### Phase 4: serve the built app and deploy

Built. These are the numbers at the end of the review fixes: `npm run check` passes, with all 9 checks, gitleaks clean afterwards, no stray `frontend/dist` and no leftover processes: 468 backend tests (pytest, 99.48% coverage), 957 frontend tests in 65 files (Vitest, 98.92% statement coverage) and 77 end-to-end tests (Playwright in Chrome). They include the tests the review added (see Review below).

- **Serving the built app:** `FrontendFiles` in `main.py`, with `config.FRONTEND_DIST` (`frontend/dist`). It is mounted last, and only when `index.html` is in the folder. A file in the build is served as itself, and any other address gets `index.html` with `Cache-Control: no-cache`. A file under `assets/` also gets `public, max-age=31536000, immutable`. An address under `/api` with no route is a 404 with a `detail`, never the page. A missing file under `assets/` is a 404 too, which is stricter than the spec's first wording, so the spec's "Built" bullet now says so. A `POST`, `PUT`, `PATCH` or `DELETE` to any other address is a 405 and writes nothing. In Supabase mode `/docs`, `/redoc` and `/openapi.json` are not routes, so those addresses return the page.
- **Tests that keep it honest:** `test_static.py` has 85 tests. The folder can be injected as `create_app(frontend_dir=...)`, and `conftest.py` points every test at a missing folder, so no test depends on a real build. `test_gate.py` walks the routes a second time with a build mounted, and checks that the frontend mount is the only open thing that isn't on the list of open routes.
- **`npm start`:** `scripts/start.mjs` loads `.env` if there is one, builds the frontend, then starts `uv run uvicorn backend.app.main:create_app --factory`. It always builds first and listens on `127.0.0.1`, on port 8000 or the one in `PORT` (a `PORT` that isn't a number stops it with "PORT must be a number."). A failed build stops it with a message and a non-zero exit. `scripts/load-settings.mjs` is the `.env` loader that `dev.mjs`, `seed.mjs` and `start.mjs` now share.
- **How `npm start` was tried:** Part F ran it in test mode only, on port 8300, with no connection to Supabase. `/` and `/deals/12` returned the same page, and the JS and CSS files came with their content types. `/api/health` answered ok, `/api/nope` gave a 404 with a `detail`, and the test sign-in worked. In real Chrome it showed the sign-in screen at `/deals/12`, then the deal after signing in and after a refresh, with no console errors. SIGTERM and SIGINT both stopped it cleanly. The failed-build branch was checked with stubbed `npm` and `uv`. Part F made that check, and the one on port 8300, before it removed the `RENDER` branches from `start.mjs`.
- **For Render:** `render.yaml` is one web service on the free plan with a Python runtime, health check `/api/health`, and the three settings named with `sync: false` and no values. It never sets `ACCOUNTABLE_TEST_MODE`. Its build command is `(command -v uv >/dev/null 2>&1 || pip install uv) && uv sync --locked --no-dev && npm ci --include=dev && npm run build -w frontend`, and its start command is `uvicorn backend.app.main:create_app --factory --host 0.0.0.0 --port $PORT`. `.python-version` pins 3.12, and `autoDeployTrigger: checksPass` deploys a push only once its checks pass.
- **Docs and agents:** the README has a "Running Accountable" section (setting up `.env`, the three ways to run it, test mode, the checks, the TLS-proxy note and Render), and the course's own text is left as it was apart from one false line about `npm run dev`. `docs/TECH_STACK.md` and `AGENTS.md` describe Supabase, Render, the settings and test mode. `ui-check` now looks at the test-mode app on port 5273, signs in with the test account and has the `browser_type` tool to do it. The "Built" bullet in `docs/specs/deployment.md` was the one spec line that changed.

Changes from the plan:

- **Serving code:** it is in `main.py`, not in a new `static.py`.
- **Cache headers:** Part A's own addition. The plan and the spec don't ask for them.
- **`start.mjs` and Render:** Part F first gave it two `RENDER` branches, one that bound `0.0.0.0` and one that skipped the frontend build when `frontend/dist/index.html` already existed. It has removed both. `npm start` is only for a computer, and Render never runs it: `render.yaml` has the plain `uvicorn` command (`uv run` would sync the dev dependencies at every start), and its build command builds `frontend/dist`.
- **A wrong method on a real API route:** Part A saw it answer 404 instead of 405 once a build is mounted. Nothing in the app does this.

Not verified:

- **Nothing has run on Render.** The first deploy will prove four things: `uvicorn` is found on the path when the service starts (the fallback is `.venv/bin/uvicorn`), the build output (`.venv` and `frontend/dist`) is still there at start, the commands run from the repo's root folder, and the free plan's 512 MB is enough for `tsc` and `vite build`. The README lists these, with the Render docs pages for what they do say.
- **`region` in `render.yaml` is `virginia`**, taken from the course's example. The user must confirm it is the Render region nearest their Supabase project before creating the service, since Render can't change it afterwards.
- **`npm start` has not been run against Supabase** by anyone. That is a by-hand step for the user (success criterion 6).
- **`.env` absent:** `npm run check` ran with the user's `.env` present and has not run without it. The tests are written not to read it, but running without the file hasn't proved that.
- **The new screens in the user's own browser:** the user hasn't used the top bar, the search or the user menu against Supabase. Part D checked the menu in real Chrome in test mode only, and `ui-check` has not been run.
- **Supabase's security advisor** reported a WARN that leaked-password protection is off, and seven INFO notices, "row-level security enabled, no policy". The notices are intended: the migrations switch row-level security on with no policies, so only the backend's own connection reaches the tables. The WARN is about a Supabase setting that is off.

### Review (independent reviewer, against docs/REVIEW.md)

The reviewer subagent reviewed the branch against `docs/REVIEW.md`. It found 2 Important findings and 5 nits. Each was checked against the code and was real, and all are fixed. The numbers in Phase 4 above are the ones after these fixes.

- **Important 1, the dashboard on Postgres (fixed by Part B):** it returned a 500 whenever an open stage held no deals. A sum over `bigint` comes back from Postgres as a `Decimal` (its type was checked on the real Postgres 17.12, types only), and a stage with no deals gave a `float`, so adding them raised. Every figure is now converted to a plain number as it leaves the query. The tests are an empty stage next to a populated one on SQLite, and tests with a stand-in connection that returns `Decimal` rows. The `BigInteger` cast that caused it was added earlier in this change, to stop an `int4` overflow.
- **Important 2, times (fixed by Parts B, E and F):** the server stored its own local time and the browser read it as its own, which only works when both are in one zone. On Render (UTC) with a browser in India or Australia, a new note was hidden from Recent activity for hours, and a stage change made west of UTC showed as hours in the future. Now every stored time is UTC, the API sends it with a `Z`, and the browser converts what it sends and shows. `docs/specs/records.md` records it, and `clock.today()` stays the server's calendar date. The new tests are `backend/tests/test_times.py`, per-zone frontend tests (`frontend/src/test/timeZone.ts`) and `e2e/time-zones.spec.ts`, which has 8 tests in Auckland and Los Angeles, since this computer's own zone is New York's in December.
- **The nits, all fixed:**
  - The new validation limits are in `docs/specs/deals.md`, `contacts.md` and `organizations.md`.
  - `useConfig` and `KEYS.config` are deleted.
  - The row-level security test takes its table list from the models and has negative tests, and `rls.py` explains its one raw SQL statement. `technical-design.md` and `TECH_STACK.md` now list it as an exception to "no raw SQL", with the SQLite foreign-key pragma.
  - The 503 on unreachable signing keys and the 30-second renewal retry are in `docs/specs/auth.md`.
  - The `RENDER` branches that nothing used are gone from `scripts/start.mjs`.
  - `.claude/agents/reviewer.md` step 3 reads the area files as well as `docs/spec.md`.
- **Existing rows in the real Supabase database:** their times were written in the server's local time and now read as UTC, so the sample data's times look shifted by that zone's offset. No migration can know the zone. Running the seed again fixes the sample data.
- **What the reviewer couldn't check:** it ran no tests, so the "Not verified" list under Phase 4 stands as it was: nothing has run on Render, `npm start` has not been run against Supabase, `npm run check` has not run without `.env`, and the user hasn't used the top bar, search or user menu against Supabase.

### Second review (reviewer against `main`)

The reviewer subagent reviewed the whole branch against `main` and found no Important findings and 5 nits. All 5 are fixed.

- **Renewal retries (`session.ts`):** after a failed renewal every API request started another one and waited for it, where `docs/specs/auth.md` says the browser tries again every 30 seconds. `renewIfDue` now leaves the next try to the timer while the token still works. A new test in `session.test.ts` makes three requests inside the 30 seconds and sees one renewal call, and it fails without the fix.
- **Plan:** `docs/changes/multi-user/plan.md` has an "Added during the build" section for the UTC times, the three scripts and the Postgres limits.
- **Spec:** `docs/specs/auth.md` has the third sign-in message ("Something went wrong. Try again.") and says requests don't wait for a renewal between tries. `search.md` and `technical-design.md` say a blank search, or one over 120 characters, finds nothing. Both already had tests.
- **Stale references:** the first lines of this file, and the comments in `tokens.css` and `tokens.test.ts`.
- **Dashboard tests:** the two Postgres-shaped tests now go through `dashboard.figures` with a stand-in connection, where they called `_open_stage_figures`, `_monthly_figures` and `_headline`. They validate the result against the `Dashboard` response model. The stand-in tells the queries apart by their number of columns, so a query that gains or loses a column fails the test loudly.
- **Proof:** `npm run check` passes: 468 backend tests (99.48% coverage), 958 frontend tests (98.93% statements) and 77 end-to-end tests. Two failures passed on a rerun and have no known cause. The first full run had one end-to-end failure in `e2e/time-zones.spec.ts`, which was Playwright's trace folder disappearing mid-run (`ENOENT` under `test-results/`) and not an assertion. Then the Stop hook's quick check failed `src/main.test.tsx` ("starts the app in the page, on the dashboard"), where the Dashboard heading hadn't shown within the default 1 second. That test passed 6 of 6 alone and 6 of 6 with every core busy, and it isn't in this change's diff. It imports the whole app and then waits 1 second, so a slow machine is the likely cause, but that isn't shown. If it fails again, give its waits a longer timeout.
- **Still not verified:** the reviewer ran nothing, and these stand as before: nothing has run on Render, `npm start` has not been run against Supabase, `npm run check` has not run without `.env`, the Postgres routes and SQL were never run there, and nobody has looked at the top bar, search or sign-in screen in a browser (`ui-check` hasn't been run).
- **Improve step (`docs/IMPROVE.md`):** two mistakes had happened in both reviews, so `AGENTS.md` now says to put new behaviour in its area file and in `plan.md` as you build it, and to search the repo for a doc's old path when moving it. `docs/STATUS.md` no longer records what's committed. `docs/IMPROVE.md` now asks about flaky tests. No check was added: a tool can't tell that a message or a limit is missing from the spec. Nothing is suggested for `docs/STANDARDS.md`.
- **Not changed:** the untracked `output/` folder (an .mp4 and a .DS_Store) isn't part of the change. It should stay out of the commit.

### Changes from the plan, all phases

- **Order:** Phase 3's steps 1 and 2 were swapped, because Part A's tests need `system` accepted and `Theme` is Part B's.
- **Files that no part's list names**, which the lead assigned to a part: `backend/app/openapi.py`, `clock.py` and `dashboard.py`, `scripts/seed.mjs`, `wait-for-api.mjs` and `load-settings.mjs`, `frontend/src/main.test.tsx`, `frontend/src/lib/format.ts` and its test, `frontend/src/components/LogActivityForm.tsx` and its test, three test files that Part E took over (`api/contacts.test.tsx`, `api/organizations.test.tsx` and `pages/deals/dealContacts.test.ts`), `backend/tests/test_times.py`, `frontend/src/test/timeZone.ts` and `e2e/time-zones.spec.ts`. The review also changed one line of `.claude/agents/reviewer.md`.
- **Spec files:** the plan expected `docs/spec.md` and `docs/specs/` to change only if something turned out wrong. Seven area files changed during the build: `deployment.md` (what serving the build does), `records.md` (times), `deals.md`, `contacts.md` and `organizations.md` (the limits), `auth.md` (the 503 and the renewal retry), and `technical-design.md` (the raw SQL exception).
- **One relaxation of ownership, in Phase 3:** Part D removed the toggle assertions in `App.test.tsx` and the three record page tests.
- **Behaviour changes:**
  - Creating a deal straight into Won only touches a contact who isn't a customer yet.
  - Dropping a deal within its own column counts as a change and updates it.
  - Limits that Postgres would enforce now give a 422: a phone of at most 60 characters, a website of at most 300 counting `https://`, and a deal value of at most 2,147,483,647.
- **Migration 0004 and the real database:** it reached the real Supabase database through the user's running `npm run dev`, which reloads on a backend change. Afterwards the version was `0004`, `settings` had `person_id` and no rows, and row-level security was on (see Phase 3).

## Running it

You need Node 24 or later, [uv](https://docs.astral.sh/uv/) and Google Chrome. `npm run check` also needs [gitleaks](https://github.com/gitleaks/gitleaks#installing). The app signs in and keeps its data on Supabase, so it also needs a `.env` file with three settings (`DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`) and an internet connection. You write `.env` by hand, and the README's "Running Accountable" section has the steps.

```
npm install     # once
npm run dev     # starts the app against Supabase and opens it in Chrome
```

The API runs on port 8000 and the web app on port 5173. Your data is in your Supabase project. A new database gets the sample data the first time the API starts. To look at the app without Supabase, run `npm run dev:test` and sign in as `test@accountable.test` with the password `test`.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the API and the web app together, signed in against Supabase. It loads `.env`. |
| `npm start` | For a computer only: always builds the frontend first, then runs one process on `127.0.0.1`, port 8000 or the port in `PORT`, that serves the built app and the API. It loads `.env`. Render doesn't run it: `render.yaml` has the plain `uvicorn` command, and its build command builds `frontend/dist`. |
| `npm run dev:test` | Starts them in test mode, on ports 8200 and 5273, with a database of its own (`data/dev-test.db`). It needs no `.env` and never contacts Supabase. |
| `npm run seed` | Puts the sample data back, replacing every record. On a Supabase database it names the database and asks you to type `yes` first. It leaves the people and their saved themes alone. |
| `npm test` | Runs all three test suites (API, then web, then end to end), carrying on after a failure, and exits with 1 if any failed, or if unit test coverage is under 80%. |
| `npm run check` | Runs every check: formatting, lint, complexity, types, secrets and `npm test`. Carries on after a failure and exits with 1 if any failed. |
| `npm run check:quick` | The same without the end-to-end tests. |
| `npm run format` | Fixes the formatting of the frontend (Prettier) and the backend (ruff). |
| `npm run test:api` / `test:web` / `test:e2e` | Runs one suite. |
| `npm run api:types` | Regenerates the frontend's API types after an API change. |

The end-to-end tests run in test mode, with their own database (`e2e/.data/test.db`) and ports (8100 and 5174), so they never touch your data, never contact Supabase and can run while `npm run dev` is running. Only `npm run dev` and `npm run seed` read `.env`.

## What's done

- **Organizations, contacts and deals:** add, edit and delete, with searchable, sortable tables, and a page for each record. Before a delete, the dialog says what else will go.
- **Pipeline:** six columns that fit the screen at 1280px and wider, with no sideways scrolling. You can move a card with the mouse, with the keyboard (Space to pick up, arrows to move, Space to drop), or with the card's "Move to stage" menu. Totals change as soon as a card moves. Late cards are pink.
- **Stage rules:** a stage change sets the usual probability, Won and Lost set the close date to today, and Won makes the contact a customer. Each change writes a "Moved from X to Y" entry in the timeline. The same rules run on the server whether the stage changes by drag, menu or form.
- **Activities:** notes, calls and emails, with follow-up dates, on contacts and deals. Timelines show the newest first, and an activity can be edited or deleted.
- **Dashboard:** four headline figures, revenue won by month, open pipeline by stage, deals won and lost, the sales funnel, follow-ups (ticking one off has Undo), and recent activity.
- **Sign-in (multi-user, Phases 1 to 3):** people are added in Supabase and sign in with an email and password. Signed out, every address shows the sign-in screen, and every API route except `/api/health` and `/api/config` answers 401. The data is in Postgres on Supabase, with row-level security on every table.
- **Who added it:** each organization, contact, deal and activity shows who added it and who last changed it, by a name made from their email, or "Sample data" for the sample records.
- **Search:** a search box in the top bar finds organizations, contacts and deals by part of a name in any case, up to 5 of each kind, and a result opens its page.
- **User menu:** the person's initials in the top bar open a menu with their name and email, a Light, Dark or System choice that is saved for each person, and Sign out.
- **How far these were tried:** the multi-user work is covered by tests in test mode. What no one has yet tried against Supabase itself is listed under "Not verified" in each of its phases.
- **Checks (plan Phase 8):**
  - Every API call takes under 4ms on the sample data (the target was 100ms).
  - Every text and background colour pair passes WCAG AA; the lowest is 4.65:1.
  - Every screen was compared at 1280 and 1440 pixels with mockup 4.
  - Dialogs trap focus and give it back when they close.

## Changes from the plan

- **No `Icon.tsx` wrapper:** lucide icons are used directly.
- **New files:**
  - `errors.py`: holds the API's three error types.
  - `ActivityIcon.tsx`: the icon for each kind of activity.
  - `useReturnFocus.ts`: gives focus back to whatever opened a dialog.
- **`Chips.tsx`:** one file holds the stage, status and Late chips.
- **Extra dependencies:**
  - `email-validator`: for email checks.
  - `httpx2`: the test client, in place of `httpx`, which warns that it's deprecated.
- **Deal list:** the table loads every deal and filters by open, won or lost in the browser. The API filter still exists.
- **Dragging between columns:** this needed its own targeting rules. With dnd-kit's defaults, a card could flip between two columns until React stopped it with an error, and the left and right arrow keys could move a card down its own column. The board now:
  - aims by the pointer;
  - allows one column change per frame;
  - sends the left and right arrow keys to the previous or next stage.
- **The Vite dev server:** the e2e web server passes `--bypass-lock`, because Vite 8 otherwise refuses to start a second dev server for the project.

## Review findings (23 Dec 2026): all fixed

A review of the `mvp` branch against `main`, following `docs/REVIEW.md`, found 3 Important problems and 10 minor ones. All are fixed, with tests, and `npm test` passes: 100 backend tests (pytest), 44 frontend tests (Vitest) and 33 end-to-end tests (Playwright).

**Important:**

1. **A deal whose main contact moved to another organization couldn't be edited or change stage from its page.** Every deal update checked the contact belonged to the deal's organization, even when the contact hadn't changed, which goes against concern 8. **Fixed:** the server only checks a newly chosen contact or organization (`deals.py`), and the deal form keeps listing the deal's own contact (`DealForm.tsx`).
2. **Ticking a second follow-up quickly lost the first one's Undo and error handling,** because callbacks passed to TanStack Query's `mutate()` run only for the latest call. **Fixed:** `FollowUps.tsx` awaits each call with `mutateAsync`.
3. **Two quick moves on the pipeline could lose an error and leave the board wrong.** **Fixed:**
   - Each move awaits its own result, so its error always shows (`PipelinePage.tsx`).
   - A failed move puts the board back only if nothing else is moving, and only the last answer replaces the board.
   - Once every move has answered, the board is fetched again (`api/pipeline.ts`).

**Minor, all fixed:**

4. Undo on a follow-up now says when it fails.
5. A drop can no longer send `index: -1`. The board works out where the card lands even when a column change is still waiting, and `applyMove` keeps any index inside the column (`Board.tsx`, `board.ts`).
6. A failed move now fetches the board again, so a card for a deleted deal doesn't linger.
7. Screen-reader announcements during a keyboard drag now give the column and position the card would land at.
8. A failed save in the deal, contact, organization and edit-activity forms no longer logs "Uncaught (in promise)".
9. The edit-activity dialog is mounted only while open, so it never shows leftover edits or old errors.
10. A dialog opened from a "⋯" menu gives focus back to the "⋯" button (`useReturnFocus.ts`).
11. "When" in Log activity means now until you change it. The field keeps up with the clock, and an untouched one logs the moment you press Log.
12. The Deals table's search matches the stage and close date as shown ("Negotiation", "12 Mar 2026"). Stages still sort in pipeline order and dates by date.
13. `GET /api/activities` lists every activity, newest first, as the spec's API table says. The seed no longer dates entries before their day when run just after midnight, and organizations and contacts now start before their deals.

## Known issues

- In light mode, the form error banner's text (Raspberry text shade on its tint) is 4.39:1, just under AA's 4.5:1, and the spec says every text pairing passes. It was like this before dark mode, and light was meant to stay as it was, so it's left. `tokens.test.ts` lists it as the one light pairing it skips.
- Opening a record that doesn't exist shows "That deal doesn't exist." Chrome's console still logs the 404 from the request behind it.
- The date and time fields use Chrome's own pickers, so they follow your computer's date format and not the app's.
- Found by the new unit tests and not fixed, because they change behaviour and so need a decision (none is confirmed in Chrome yet):
  - Dropping a card that is held while a refresh removes its deal (say it was deleted elsewhere) throws in `Board.tsx`'s `handleEnd`, which should treat it like a cancelled drag.
  - Releasing the pointer outside every column drops the card where it last hovered and doesn't put it back. The comment above `lastOver` says the last target is kept for one frame only.
  - If the pipeline's refetch fails after a failed move, `PipelinePage` replaces the whole board with the error and doesn't keep it on screen with the toast.
  - `Panel` has no accessible name when `title` isn't a plain string and `labelledBy` isn't given. Nothing uses it that way today.
