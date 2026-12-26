This project will use the following high level technical stack:

1. Node.js 26, the current LTS (24 or later works) / TypeScript for the frontend, using React and Vite, in `frontend/`
2. Python 3.12 for the backend using uv, with FastAPI, in `backend/`, with `pyproject.toml` and `uv.lock` at the repo root

The frontend gets its data from the backend's JSON API. The backend keeps the data in a local SQLite database file, using SQLAlchemy Core with no raw SQL, and fills it with the sample data when the database is new.

Prefer popular, well-supported libraries to custom code, such as for the data tables, the charts and the drag-and-drop pipeline. Don't hand-roll what a mature library does well. For the MVP, the frontend uses:

- TanStack Table for the data tables
- Recharts for the charts
- dnd-kit for the drag-and-drop pipeline, with its keyboard sensor turned on so cards can be moved without a mouse
- React Router for the routes
- TanStack Query for loading data and for optimistic updates, such as a pipeline card moving before the server has saved it
- Radix UI primitives for dialogs, menus and dropdowns, for their built-in accessibility
- Lucide for icons

The brand's fonts (Instrument Sans, Instrument Serif and JetBrains Mono) are bundled with the frontend through the `@fontsource` npm packages, not loaded from Google Fonts, so the app works with no internet connection.

The supported browser is Google Chrome, on screens at least 1280 pixels wide.

For now it runs locally. Later, Supabase will provide sign-in and the database, and the app will be deployed to Render.

Commands are npm scripts in a `package.json` at the repo root, with `frontend/` as an npm workspace, so they work the same on Mac, Linux and Windows:

- `npm run dev` starts the backend and the frontend together
- `npm test` runs all the tests and fails if any test fails, or if unit test coverage is under 80%
- `npm run check` runs every check (formatting, lint, complexity, types, secrets and `npm test`) and fails if any fails; `npm run check:quick` skips the end-to-end tests
- `npm run format` fixes the formatting
- `npm run seed` resets the database to the sample data

`docs/STATUS.md` says how to run the app. `README.md` is the course's own guide, so leave it as it is.

Testing will cover:

1. Unit tests for the frontend, using Vitest
2. Unit tests for the backend, using pytest
3. End-to-end tests of the whole app in a browser, in `e2e/`, using Playwright Test (`@playwright/test`) with the installed Google Chrome. They start the app themselves, so `npm test` needs nothing else running.

The tests use a database of their own, so running them never changes your data.

The checks use these tools, all configured in the repo:

1. Frontend: Prettier (`frontend/.prettierrc.json`) and ESLint (`frontend/eslint.config.js`) with the recommended typescript-eslint, React Hooks and jsx-a11y rules, `tsc`, and coverage from Vitest (`frontend/vite.config.ts`)
2. Backend: `ruff format` and `ruff check` and coverage from pytest-cov (`pyproject.toml`), and `ty` for types
3. Both: a cyclomatic complexity of at most 15 per function (ESLint's `complexity` rule, ruff's C901 rule), and at least 80% unit test coverage
4. Secrets: gitleaks (`.gitleaks.toml`), which scans the files and the git history. It's the one tool installed outside npm and uv: see https://github.com/gitleaks/gitleaks#installing. The git-ignored `.env` is allowed.

Hooks keep the checks from being skipped:

1. A git pre-commit hook, run by lefthook (`lefthook.yml`, installed by `npm install`), formats the staged files, then lints, type checks and runs gitleaks on what is staged. It leaves out the tests to stay quick.
2. Two hooks for the coding agent, Claude Code (`.claude/settings.json`, scripts in `.claude/hooks/`): one runs `npm run check:quick` when a turn finishes and sends a failure back once, and one blocks any edit to `.env`.

CI runs on GitHub Actions (`.github/workflows/ci.yml`): one job, `check`, on every push to any branch. It runs gitleaks over the files and the whole history first, then installs Node and uv and runs `npm run check:quick`: every check except the end-to-end tests, which are slow. Those run only on the developer's computer, in `npm run check`, so that is run before each merge. It uses no secrets.
