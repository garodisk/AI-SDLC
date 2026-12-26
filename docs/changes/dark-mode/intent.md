# Intent: dark mode

## Problem

Accountable only has a light mode, and some people prefer a dark screen.

## Proposed outcome

A dark mode with a toggle on every page, across every section.

## Constraints

- Light mode stays the default, and the app remembers the choice.
- Light mode looks exactly as it does today, apart from the toggle.
- Colors stay in one place, as tokens, with no scattered overrides.
- Text in dark mode meets the same contrast rules as spec.md.
- Charts, dialogs and messages follow the mode too.
- No new dependencies unless the plan makes the case for one.

## Decisions

Resolved while reviewing this intent against `docs/spec.md` and the brand skill:

- **Remembering the choice:** the mode is saved on the backend as a single user preference, not only in the browser, so it's remembered across browsers on the machine. This adds a small settings store (one key/value row), an Alembic migration, and a read/write endpoint, all on the existing SQLAlchemy Core and Alembic setup, so no new dependency. The browser may keep a copy of the last mode as a first-paint hint, to avoid a flash of the wrong theme on load, but the backend is the source of truth.
- **The toggle:** one global control, present on every page, in the page header at the top-right, alongside the page's main action (such as "New deal"). It uses a consistent header slot across all five sections, including the pages with no main action (the Dashboard and the record pages), and has an accessible label.
- **The dark palette:** from the brand skill. Page background `#04232E`, near-black panels and cards, Sea Mist ink, and the bright brand colours (Sea Green, Marigold) lightened for text on dark. Light mode is unchanged.

## Not in this change

- Following the device's own dark mode setting.
- A layout for phones.

## Success criteria

1. npm run check passes.
2. A new end-to-end test proves that the toggle works and is remembered after a reload.
3. Screenshots of the dashboard and the pipeline in both modes are saved in docs/changes/dark-mode/.
