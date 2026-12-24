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

Only read the current change's folder, the one named after the branch you're on. The other folders are history: what's still true from them is already in `docs/spec.md`. A change updates `docs/spec.md` so it describes the product as it will be once the change is merged.

## Testing

Run `npm test` from the repo root before you call any piece of work done, and fix failures until it passes.

It runs every suite, even after one fails, then prints a summary and exits with 1 if any failed:

- `npm run test:api`: the backend unit tests (pytest, `backend/tests/`)
- `npm run test:web`: the frontend type check and unit tests (tsc and Vitest, `frontend/src/**/*.test.ts(x)`)
- `npm run test:e2e`: the end-to-end tests (Playwright in Google Chrome, `e2e/`)

The end-to-end tests start their own API and web servers, with their own database and ports (8100 and 5174), so they can run while `npm run dev` is running and they never touch your data.

Update `docs/STATUS.md` when you finish a piece of work
