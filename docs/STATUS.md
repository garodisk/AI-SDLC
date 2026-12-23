# Status

Working on the MVP on the `mvp` branch.

- **Plan:** done. `docs/intent.md` was updated after an interview, adding the business behind the sample data, what deleting each record does to linked records, stage probabilities, what moving a deal to Won or Lost changes, which timelines show which activities, the dashboard's 12-month window, sample data size and relative dates, Chrome at 1280px and wider, and success criteria for speed, keyboard use, contrast and daily use.
- **Design:** `docs/spec.md` written: requirements, screens, look and feel, sample data and technical design, with 11 concerns at the top, all agreed as proposed. `docs/TECH_STACK.md` now names the frontend libraries, the bundled fonts and Chrome as the supported browser.
- **Design, mockups:** three directions in `docs/mockups/`, each an HTML file with a dashboard and a pipeline screenshot: `1-midnight-rail`, `2-ledger` and `3-colour-band`. They share their sample figures through `shared.js`.
- **Design, chosen:** mockup 1's dashboard and shell with mockup 3's pipeline, full width, with no sideways scrolling. It's drawn in `docs/mockups/4-chosen.html` and recorded in `docs/spec.md` under "Chosen design".
- **Build, plan:** `docs/plan.md` written, covering files that change, the order of work in 8 phases, risks, and proof (pytest, Vitest and Playwright tests mapped to the success criteria). No code yet.
- **Build, plan revised:** the backend keeps one module per kind of record, with routers that only handle HTTP. `stages.py` and `pipeline.py` replace `rules.py`, `positions.py` and `queries.py`. Alembic migrations start from day one. The frontend's API types are generated from the server's OpenAPI description, and the frontend has one API file per area.
- **Next:** question the plan, then build it in a fresh session.

The app hasn't been built yet, so there's nothing to run.
