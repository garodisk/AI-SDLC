# Status

The MVP is built and merged into `main`. Working on the harness on the `harness` branch.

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

Sign-in, search and a user menu, on Supabase. Nothing is built yet: so far the intent is written, the spec is split, the spec describes the change and the plan is written.

- **Intent:** `docs/changes/multi-user/intent.md` is written. Three answers were added: the theme is saved per user on the backend, the top-bar search is a global search that leaves the tables' and the Pipeline's filter boxes as they are, and a person is shown by a name made from their email.
- **Supabase:** `.env` is set up and `uv run course/check_supabase.py` ends with "All good". The Supabase MCP server is connected read-only, for this folder only.
- **The spec, split by area:** `docs/spec.md` is now a short summary of the product with an index, and the detail is in 14 files in `docs/specs/` (platform, records, organizations, contacts, deals, activities, pipeline, dashboard, app-shell, tables-and-forms, look-and-feel, sample-data, technical-design and quality). Each part was copied over by line, so what the spec says is unchanged. Only the headings moved up a level, and the two links between sections now point across files. `AGENTS.md` now says to read `docs/spec.md`, then only the area files a change touches, and to keep every spec file a change affects up to date in the same change. `docs/REVIEW.md`'s two spec checks cover the area files. No code changed.
- **The spec, with the change:** `docs/spec.md` and the area files now describe the product as it will be once `multi-user` is merged. Three area files are new: `auth.md` (who can sign in, the sign-in screen, the session, what the API refuses, people's names and test mode), `search.md` and `deployment.md` (the settings, Render and the database). The others changed where the product does: `platform`, `records` (who added and last changed a record), `organizations`, `contacts`, `deals`, `activities`, `dashboard`, `pipeline`, `app-shell` (a top bar with the search and the user menu replaces the dark-mode toggle), `tables-and-forms`, `look-and-feel`, `sample-data`, `technical-design` (the API, the data, Postgres) and `quality`. No code changed, and `docs/mockups/` is as it was. The concerns raised are for the plan to settle.
- **Plan:** `docs/changes/multi-user/plan.md` is written, in four phases: sign-in and the database, search, the user menu, then serving the built app and deploying it to Render (success criterion 6 needs it). Its files are in seven parts, each file in one part only, so different agents can build them side by side: backend identity and database, backend records and search, frontend sign-in and session, frontend top bar and menu, frontend "who added it", test setup and scripts, and deploy and docs. It adds two backend dependencies, `psycopg[binary]` and `pyjwt[crypto]`, and none for the frontend. The plan's Risks and the Proof list the unit and end-to-end tests. No code is written yet.
- **Left alone, since they're code or agent files:** two comments in `frontend/src/styles/tokens.css` and one in `tokens.test.ts` still say "docs/spec.md" for the colour rules, which are now in `docs/specs/look-and-feel.md`. `.claude/agents/ui-check.md` reads `docs/spec.md` for "Sections and screens" and `.claude/agents/reviewer.md` reads `docs/spec.md`, and both should now go through the area files.

## Running it

You need Node 24 or later, [uv](https://docs.astral.sh/uv/) and Google Chrome. `npm run check` also needs [gitleaks](https://github.com/gitleaks/gitleaks#installing).

```
npm install     # once
npm run dev     # starts the app and opens it in Chrome
```

The API runs on port 8000 and the web app on port 5173. Your data is kept in `data/accountable.db`, which is created and filled with sample data the first time the app starts.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the API and the web app together. |
| `npm run seed` | Puts the sample data back, replacing everything. |
| `npm test` | Runs all three test suites (API, then web, then end to end), carrying on after a failure, and exits with 1 if any failed, or if unit test coverage is under 80%. |
| `npm run check` | Runs every check: formatting, lint, complexity, types, secrets and `npm test`. Carries on after a failure and exits with 1 if any failed. |
| `npm run check:quick` | The same without the end-to-end tests. |
| `npm run format` | Fixes the formatting of the frontend (Prettier) and the backend (ruff). |
| `npm run test:api` / `test:web` / `test:e2e` | Runs one suite. |
| `npm run api:types` | Regenerates the frontend's API types after an API change. |

The end-to-end tests use their own database (`e2e/.data/test.db`) and ports (8100 and 5174), so they never touch your data and can run while `npm run dev` is running.

## What's done

- **Organizations, contacts and deals:** add, edit and delete, with searchable, sortable tables, and a page for each record. Before a delete, the dialog says what else will go.
- **Pipeline:** six columns that fit the screen at 1280px and wider, with no sideways scrolling. You can move a card with the mouse, with the keyboard (Space to pick up, arrows to move, Space to drop), or with the card's "Move to stage" menu. Totals change as soon as a card moves. Late cards are pink.
- **Stage rules:** a stage change sets the usual probability, Won and Lost set the close date to today, and Won makes the contact a customer. Each change writes a "Moved from X to Y" entry in the timeline. The same rules run on the server whether the stage changes by drag, menu or form.
- **Activities:** notes, calls and emails, with follow-up dates, on contacts and deals. Timelines show the newest first, and an activity can be edited or deleted.
- **Dashboard:** four headline figures, revenue won by month, open pipeline by stage, deals won and lost, the sales funnel, follow-ups (ticking one off has Undo), and recent activity.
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
