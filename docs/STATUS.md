# Status

Working on the MVP on the `mvp` branch.

- **Plan:** done. `docs/intent.md` was updated after an interview, adding the business behind the sample data, what deleting each record does to linked records, stage probabilities, what moving a deal to Won or Lost changes, which timelines show which activities, the dashboard's 12-month window, sample data size and relative dates, Chrome at 1280px and wider, and success criteria for speed, keyboard use, contrast and daily use.
- **Design:** `docs/spec.md` written: requirements, screens, look and feel, sample data and technical design, with 11 concerns at the top, all agreed as proposed. `docs/TECH_STACK.md` now names the frontend libraries, the bundled fonts and Chrome as the supported browser.
- **Design, mockups:** three directions in `docs/mockups/`, each an HTML file with a dashboard and a pipeline screenshot: `1-midnight-rail`, `2-ledger` and `3-colour-band`. They share their sample figures through `shared.js`.
- **Design, chosen:** mockup 1's dashboard and shell with mockup 3's pipeline, full width, with no sideways scrolling. It's drawn in `docs/mockups/4-chosen.html` and recorded in `docs/spec.md` under "Chosen design".
- **Build, plan:** `docs/plan.md` written, covering files that change, the order of work in 8 phases, risks, and proof (pytest, Vitest and Playwright tests mapped to the success criteria). No code yet.
- **Build, plan revised:** the backend keeps one module per kind of record, with routers that only handle HTTP. `stages.py` and `pipeline.py` replace `rules.py`, `positions.py` and `queries.py`. Alembic migrations start from day one. The frontend's API types are generated from the server's OpenAPI description, and the frontend has one API file per area.
- **Build:** the MVP is built, following `docs/plan.md` phase by phase. Every test in the plan's Proof section is written and passing: 96 backend tests (pytest), 36 frontend tests (Vitest) and 32 end-to-end tests (Playwright in Chrome).
- **Next:** the Test stage. Walk through it in Chrome as a salesperson would (success criterion 8), and judge whether you'd use it every day (criterion 11).

## Running it

You need Node 24 or later, [uv](https://docs.astral.sh/uv/) and Google Chrome.

```
npm install     # once
npm run dev     # starts the app and opens it in Chrome
```

The API runs on port 8000 and the web app on port 5173. Your data is kept in `data/accountable.db`, which is created and filled with sample data the first time the app starts.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the API and the web app together. |
| `npm run seed` | Puts the sample data back, replacing everything. |
| `npm test` | Runs all three test suites (API, then web, then end to end), carrying on after a failure, and exits with 1 if any failed. |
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

## Known issues

- Opening a record that doesn't exist shows "That deal doesn't exist." Chrome's console still logs the 404 from the request behind it.
- The date and time fields use Chrome's own pickers, so they follow your computer's date format and not the app's.
