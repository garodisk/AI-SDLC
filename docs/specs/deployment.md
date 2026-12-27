# Deployment

Part of the [Accountable spec](../spec.md).

One app, run three ways: for development on a computer, built and served the way Render serves it, and on Render itself.

## Settings

Three settings tell the app where its data and its sign-in are:

| Setting | What it is |
|---|---|
| `DATABASE_URL` | The Supabase project's session pooler connection string, ending `:5432/postgres`. It contains the database password. |
| `SUPABASE_URL` | The project's URL, `https://<project ref>.supabase.co`. |
| `SUPABASE_PUBLISHABLE_KEY` | The publishable key, starting `sb_publishable_`. It's the only key that reaches the browser. |

- On a computer they're in `.env` in the project's folder, which git ignores. The person setting it up writes it by hand.
- On Render they're entered in Render's settings. `render.yaml` names them and holds no values, so nothing secret is in git.
- If one is missing or looks wrong, the API refuses to start and says which one, without printing any value.
- The tests need none of them (see [Test mode](auth.md#test-mode)).

## Ways to run it

- **Development:** `npm run dev` starts the API on port 8000 and the web app on port 5173, which proxies `/api` to the API. It signs in against Supabase, so it needs `.env` and an internet connection.
- **Built, the way Render runs it:** `npm start`, for a computer only, builds the frontend, then starts one process on `127.0.0.1`, port 8000 or the port in `PORT`, that serves the built frontend and the API. Render doesn't run `npm start`: its build builds the frontend, and it starts the same app with `uvicorn` directly. An `/api/...` address gets the API, or a 404 with `{ "detail": "message" }` if there's no such route. A file in the build is served as itself, and every other address gets the frontend, so a refresh on `/deals/12` still works, except that a missing file under `assets/` is a 404, so an old script isn't answered with a page of HTML. The page is sent with `Cache-Control: no-cache`, and the files under `assets/`, whose names change with their content, are cached for a year. Only reading is served: a `POST`, `PUT`, `PATCH` or `DELETE` to an address that isn't an API route answers 405 and writes nothing.
- **Test mode:** `npm run dev:test` starts the development servers in test mode, with a database of their own (see [Test mode](auth.md#test-mode)). ui-check uses it, and so can anyone who wants to look at the app without Supabase.

## On Render

- One web service on Render's free plan, described by `render.yaml` at the root of the repo. FastAPI serves the built frontend and the API from it, and it answers at its onrender.com address.
- Render's build installs the backend and builds the frontend. When the service starts, the migrations run, then the app. Its health check is `GET /api/health`.
- Render's free web service goes to sleep when nobody has used it for a while, so the first page after a pause is slow while it wakes up. Supabase's free plan likewise pauses a project that has gone unused for a long time.

## The database

- The data is in Postgres on Supabase, reached through its session pooler, with SQLAlchemy Core. The tests keep their own SQLite databases.
- Migrations run every time the API starts, on Postgres and on SQLite alike.
- A database that's new, whose tables the migrations have just created, starts with the sample data (see [Sample data](sample-data.md)). An existing database is never filled again when the app starts, even if every record in it has been deleted.
- The data in a local SQLite file from before this change isn't moved to Supabase, and the app no longer reads it.
