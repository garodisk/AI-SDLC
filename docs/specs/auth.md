# Sign-in and people

Part of the [Accountable spec](../spec.md).

Accountable is for a small team. Everyone signs in, everyone works on the same records, and everyone can do everything. There are no roles or permissions.

## Who can sign in

- **Only people added in Supabase.** Someone with access to the Supabase project adds each person in the dashboard, under Authentication, Users, with an email and a password.
- **No sign-up.** Sign-ups are turned off in Supabase, so nobody can make an account for themselves. The app has no sign-up page, no password reset, and no sign-in with Google or by magic link.
- **Email and password**, checked by Supabase Auth. The browser holds only Supabase's publishable key. The database password and Supabase's secret keys never reach the browser, and no file in git contains them.

## The sign-in screen

When nobody is signed in, it shows at whatever address was asked for, in place of every page. There's no separate sign-in address. It has no sidebar and no top bar.

- A white panel, 400px wide, rounded 12px, with the soft shadow and 32px padding, centred on the page background. In dark mode it's the dark panel colour.
- From the top: the "Accountable" wordmark, the H1 "Sign in", an "Email" field, a "Password" field, and a full-width primary "Sign in" button (Sea Green, Midnight text).
- Under the button, in muted text: "There's no sign-up. Ask whoever runs Accountable for your team to add you."
- The fields have labels and the browser can fill them in. Enter in either field signs in.
- **While it checks**, the button is disabled and says "Signing in…".
- **Mistakes** show in the Raspberry text shade, with an icon, so colour is never the only signal:
  - An empty field: "Enter your email." or "Enter your password." under that field.
  - A wrong email or password: "That email and password don't match." under the button. It doesn't say which of the two was wrong.
  - Supabase can't be reached, or answers with a server error: "Couldn't reach the sign-in service. Check your internet connection and try again."
  - Anything else, such as Supabase answering 429 (too many tries) or an answer the app can't read: "Something went wrong. Try again."
- **After signing in**, the person lands on the page they asked for, and the browser's Back button works as before.
- While the app finds out whether someone is already signed in, it shows only the page background, so a signed-in person never sees the sign-in screen flash.
- The screen follows the theme last used in this browser, or the device's setting if there's none.

## The session

- When someone signs in, Supabase gives the browser a session. The browser keeps it, so a refresh, or closing and reopening Chrome, doesn't sign them out. It sends the session's access token with every API request, and renews the session before the token runs out.
- The session ends when the person chooses **Sign out** in the user menu, or when it can't be renewed, for example because they were removed in Supabase. Then the sign-in screen shows.
- If a renewal fails only because the sign-in service can't be reached (no connection, or Supabase answers 429 or a server error), the person stays signed in while their token still works, and the browser tries again every 30 seconds. Requests made in between use the token they have and don't wait for a renewal. Once the token has run out, the session ends. A renewal that Supabase refuses ends it at once.
- Signing out ends the session in that browser only. It also clears every record the app held in the browser, so the next person to sign in there sees none of them.
- If the API answers 401 to a signed-in person, the app treats it as a session that has ended. After they sign in again they come back to the page they were on.

## What the API refuses

- Every API route needs a valid access token in an `Authorization: Bearer` header, except `GET /api/health` and `GET /api/config`, which show no records, and `POST /api/test-sign-in`, which exists only in test mode. Without a valid token a route does nothing and answers 401 with `{ "detail": "Sign in to continue." }`.
- The interactive API documentation and the OpenAPI description aren't served in Supabase mode, so they aren't an open route either.
- The backend checks the token on every request: its signature, against the signing keys Supabase publishes for the project (fetched from `SUPABASE_URL` and kept for a while, not fetched on every request), its expiry, its issuer and its audience.
- If the signing keys can't be fetched and none were kept from an earlier fetch, the backend answers 503 with `{ "detail": "Couldn't check your sign-in just now. Try again in a moment." }` and not 401, so a break in the network doesn't sign everyone out. After a failed fetch it goes on with the keys it kept, if it has any.
- The backend takes who is signed in from the token and from nowhere else, not from the body, the address or any other header. A request can't say who it's from.
- Removing someone in Supabase doesn't cancel a token already given out. It stops working when it runs out, up to an hour later by Supabase's default.

## People

- The app keeps a record of each person who has signed in: their Supabase id and their email, with the times it was added and last changed. It's added the first time the person's token is accepted, and the email is updated if it changes in Supabase. The record stays if the person is later removed from Supabase, so what they added still shows their name. No screen lists people.
- **Name and initials** are made from the email, since that's all Supabase holds about a person:
  - Take what's before the @ and cut it at any "+". Split it into words at ".", "_" and "-", take out any digits, and capitalise each word. `maya.chen@acme.com` is "Maya Chen", and `dev@acme.com` is "Dev".
  - The initials are the first letters of the first and last words: "MC" and "D".
  - If nothing is left, the whole email is the name and its first character is the initial.
- The name is what's shown for who added or changed a record (see [Records](records.md)), on activity timelines and in the user menu (see [App shell](app-shell.md)).

## Test mode

The end-to-end tests and ui-check sign in without anyone's real password and never touch Supabase.

- The backend has a **test mode**, switched on by the setting `ACCOUNTABLE_TEST_MODE=1`. Only the test servers set it: the end-to-end tests' servers and `npm run dev:test`. `.env` and Render never do, and the backend refuses to start in test mode on Render, where `RENDER` is set.
- In test mode the backend ignores `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, whether or not they're in `.env`. It uses the SQLite file named by `ACCOUNTABLE_DB`, and nothing in the app contacts Supabase.
- `GET /api/config` says it's test mode, and the sign-in screen is the same screen. It accepts one built-in test account, `test@accountable.test` with the password `test`, and nothing else. The backend turns it into a token that it signed itself, through `POST /api/test-sign-in`, and accepts that token only in test mode.
- A test mode database starts with the sample data, like any new database.
