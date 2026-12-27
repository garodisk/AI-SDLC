# App shell

Part of the [Accountable spec](../spec.md).

When nobody is signed in, none of this shows: every address shows the sign-in screen (see [Sign-in and people](auth.md)).

- A fixed **sidebar** on the left, on a Midnight background. It's 232px wide when the window is 1440px or wider. Below that, it becomes a 72px icon rail with the same links, each with a tooltip and an accessible label. It contains:
  - The "Accountable" wordmark at the top.
  - Links to the five sections, with Lucide icons, in this order: Dashboard, Pipeline, Deals, Contacts, Organizations.
  - The current section has a Sea Green marker and Sea Green icon. Sidebar text is Sea Mist.
- A **main area** on the page background. It starts with the top bar. Below that, each page's title (H1) is at the top left and its main action at the top right, such as "New deal". The Dashboard and the record pages have no main action.
- A **top bar** across the top of the main area, on every page. It's there too while a record is loading and when a record or a page doesn't exist. It has no surface of its own, so no background, no border and no rule: it's the page showing through. It's 40px tall, with 24px of space below it.
  - On the left, the **search box** (see [Search](search.md)), 360px wide, with a magnifying-glass icon, in the same style as a form's text fields.
  - On the right, the **user menu's button**: the person's initials in a 40px rounded square, styled as a secondary button (white with Midnight text and the soft shadow, and in dark mode the card colour with Sea Mist text). Its accessible label is "User menu".
- The **user menu** opens under that button, aligned to its right edge, like the app's other menus (on the raised surface in dark mode). From the top, it holds:
  - The person's name, with their email under it in muted text. These aren't choices.
  - **Theme**, with three choices: Light (a sun icon), Dark (a moon icon) and System (a monitor icon). The current one has a check, and choosing one applies it at once.
  - **Sign out**, with a log-out icon, after the theme choices. It ends the session (see [Sign-in and people](auth.md)).
  - It works by keyboard like any menu: Enter or Space opens it, the arrow keys move, Escape closes it, and focus returns to the button.
- **Theme:**
  - Light and Dark switch the whole app between the two. System follows the device's setting, and changes with it while the app is open.
  - The choice is saved for the signed-in person on the backend, so it's the same in every browser they sign in from. If the save fails, the app goes back to the choice it had and a message says so. Someone who hasn't chosen has Light.
  - The last choice is also kept in the browser, so the right theme shows on first paint, before the backend answers, and on the sign-in screen. With none kept, the device's setting applies until the backend answers.
- The content fills the full width of the window, with 32px padding (24px when the sidebar is a rail). The top bar sits inside that padding. Nothing on any page scrolls sideways at 1280px or wider.
- **Routes:** `/` (dashboard), `/pipeline`, `/deals`, `/deals/:id`, `/contacts`, `/contacts/:id`, `/organizations`, `/organizations/:id`. The browser's Back button works throughout, and every page has its own URL that survives a refresh. There's no sign-in address: the sign-in screen shows at whatever address was asked for, and that page opens once the person has signed in.
- Opening a record that doesn't exist shows a message such as "That deal doesn't exist."
