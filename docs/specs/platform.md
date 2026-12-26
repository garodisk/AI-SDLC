# Platform

Part of the [Accountable spec](../spec.md).

- **Browser:** Google Chrome on a laptop or desktop screen at least 1280 pixels wide, in light or dark mode. Other browsers and narrower screens aren't tested.
- **Runs locally and on the web:** one documented command starts it, on Mac, Linux and Windows, and the same app runs on Render (see [Deployment](deployment.md)). It needs an internet connection, since its data and its sign-in are on Supabase. The tests need none.
- **Signed in:** everyone signs in with an email and password, and nothing in the app can be seen or changed without it (see [Sign-in and people](auth.md)). Everyone who signs in can do everything.
- **Shared:** a small team uses one Accountable and works on the same records. When someone else changes a record, you see it the next time that page's data loads. There's no live updating, and if two people change the same record, the last save wins.
- **Keeps every change:** a change is still there after a browser refresh, and every time the app starts it shows every change anyone made before.
- **Reset:** one documented command puts the sample data back, to start again from scratch. On a Supabase database it asks first, since it replaces everyone's records: it says which database it's about to replace, and carries on only if the answer is "yes". It leaves the people and their saved theme choices alone. The tests' own SQLite databases are reset without asking.
- **Appearance:** a light and a dark mode, and a System choice that follows the device's setting. It's chosen in the user menu (see [App shell](app-shell.md)) and saved for each person, so it's the same in any browser they sign in from. Light is the default for someone who hasn't chosen.
