# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

Read `docs/spec.md` first. It describes the whole product as it stands today, and it's the authority on what the product does and how it looks.

- `docs/spec.md`: the product as it stands today
- `docs/changes/<branch name>/`: one folder per change, named after its branch, with its `intent.md` (what the change is for) and `plan.md` (how it gets built)
- `docs/TECH_STACK.md`: the stack
- `docs/BRAND.md`: the look, for UI work
- `docs/STANDARDS.md`: how code is written in this repo. Follow it in every change
- `docs/STATUS.md`: what's done so far
- `docs/IMPROVE.md`: the step to follow at Deploy, after the review fixes and before the merge

Only read the current change's folder, the one named after the branch you're on. The other folders are history: what's still true from them is already in `docs/spec.md`. A change updates `docs/spec.md` so it describes the product as it will be once the change is merged.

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
