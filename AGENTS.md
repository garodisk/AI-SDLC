# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

Read `docs/spec.md` first. It's a short summary of the whole product as it stands today, with an index of the area files in `docs/specs/`. Then read only the area files the current change touches. The summary and the area files together are the authority on what the product does and how it looks.

- `docs/spec.md`: a short summary of the product as it stands today, and the index of the area files
- `docs/specs/<area>.md`: the detail of one product area as it stands today, such as `docs/specs/deals.md`
- `docs/changes/<branch name>/`: one folder per change, named after its branch, with its `intent.md` (what the change is for) and `plan.md` (how it gets built)
- `docs/TECH_STACK.md`: the stack
- `docs/BRAND.md`: the look, for UI work
- `docs/STANDARDS.md`: how code is written in this repo. Follow it in every change
- `docs/STATUS.md`: what's done so far
- `docs/IMPROVE.md`: the step to follow at Deploy, after the review fixes and before the merge

Only read the current change's folder, the one named after the branch you're on. The other folders are history: what's still true from them is already in the spec. A change keeps every spec file it affects up to date in the same change, `docs/spec.md` and the area files in `docs/specs/`, so they describe the product as it will be once the change is merged. If a change brings in a new area, add an area file for it and add it to the index in `docs/spec.md`.

Two mistakes recur, so guard against them while you build, not at the review. When you add behaviour the spec doesn't describe, such as a message, a limit or an edge case, put it in its area file in the same step, and add anything the plan doesn't list to `plan.md`. When you move, split or rename a doc, search the whole repo for its old path, including code comments and `.claude/agents/`, and fix what points at it. `docs/STATUS.md` records what's built and checked, not what's committed or merged: `git log` knows that.

## Settings, running it and test mode

The app signs in and keeps its data on Supabase, so it needs three settings: `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. On this computer they're in `.env` at the repo root, which git ignores and which the user writes by hand (`README.md` has the steps). The values are secret: don't print one or put one in a file, a log or a commit. On Render they're entered in Render's settings, and `render.yaml` names them and holds no values.

- `npm run dev` runs the app signed in against Supabase, on ports 8000 and 5173. It loads `.env` and needs an internet connection. A new Supabase database gets the sample data the first time the API starts.
- `npm start` builds the frontend and serves it with the API from one process on port 8000, to try the built app on this computer. Render runs the plain `uvicorn` command in `render.yaml`, not `npm start`.
- `npm run dev:test` runs the app in test mode, on ports 8200 and 5273, with its own database (`data/dev-test.db`). Sign in as `test@accountable.test` with the password `test`. It needs no `.env` and never contacts Supabase. This is the one to look at in a browser, and the one `ui-check` uses.
- **Test mode** (`ACCOUNTABLE_TEST_MODE=1`) is for the tests and `npm run dev:test` only. Never set it in `.env` or `render.yaml`: the app refuses to start in it on Render. The tests, `npm run check` and CI run in test mode and need no `.env`, and the end-to-end tests fail on any request to Supabase.
- Changes to the real database go through the migrations in `backend/migrations/`, which run when the API starts. The Supabase MCP server is connected read-only, to look and not to change. `npm run seed` replaces every record, and on a Supabase database it asks the user to type `yes` first.

## Checks and testing

Run `npm run check` from the repo root before you call any piece of work done, and fix what it finds until it passes. Never weaken a rule to make it pass: if a rule doesn't suit the project, ask first.

It runs every check, even after one fails, then prints a summary and exits with 1 if any failed:

- Prettier and ESLint for the frontend (the recommended TypeScript, React Hooks and accessibility rules)
- `ruff format` and `ruff check` for the backend
- a cyclomatic complexity of at most 15 per function, from ESLint's `complexity` rule and ruff's C901 rule
- `tsc` for the frontend and `ty` for the backend
- gitleaks across the files and the history (the git-ignored `.env` is allowed, see `.gitleaks.toml`)
- `npm test`, with unit test coverage of at least 80% for the frontend and for the backend

While you work, `npm run check:quick` runs the same checks without the end-to-end tests, and `npm run format` fixes the formatting. CI on GitHub runs `npm run check:quick` too, so `npm run check` on your computer is the only run of the end-to-end tests: don't skip it before a merge.

`npm test` runs every suite, even after one fails, then prints a summary and exits with 1 if any failed:

- `npm run test:api`: the backend unit tests (pytest, `backend/tests/`)
- `npm run test:web`: the frontend type check and unit tests (tsc and Vitest, `frontend/src/**/*.test.ts(x)`)
- `npm run test:e2e`: the end-to-end tests (Playwright in Google Chrome, `e2e/`)

The two unit test suites fail if their coverage is under 80%.

The end-to-end tests start their own API and web servers, with their own database and ports (8100 and 5174), so they can run while `npm run dev` is running and they never touch your data.

## Hooks

- A git pre-commit hook (lefthook, `lefthook.yml`) formats the staged files, then lints them, checks the types and runs gitleaks over what is staged. It skips the tests. `npm install` sets it up.
- When you finish a turn, a Stop hook (`.claude/hooks/check-on-stop.mjs`) runs `npm run check:quick`. If it fails, you are sent the failures once to fix, and the next stop is allowed, so it can't loop.
- A PreToolUse hook (`.claude/hooks/block-env-edits.mjs`) blocks any edit to `.env`, which holds secrets. If one is needed, ask the user to make it. Its tests run with `node --test .claude/hooks/`.

Update `docs/STATUS.md` when you finish a piece of work
