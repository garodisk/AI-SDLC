# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/intent.md`: what we're building
- `docs/TECH_STACK.md`: the stack
- `docs/BRAND.md`: the look, for UI work
- `docs/STATUS.md`: what's done so far

## Testing

Run `npm test` from the repo root before you call any piece of work done, and fix failures until it passes.

It runs every suite, even after one fails, then prints a summary and exits with 1 if any failed:

- `npm run test:api`: the backend unit tests (pytest, `backend/tests/`)
- `npm run test:web`: the frontend type check and unit tests (tsc and Vitest, `frontend/src/**/*.test.ts(x)`)
- `npm run test:e2e`: the end-to-end tests (Playwright in Google Chrome, `e2e/`)

The end-to-end tests start their own API and web servers, with their own database and ports (8100 and 5174), so they can run while `npm run dev` is running and they never touch your data.

Update `docs/STATUS.md` when you finish a piece of work
