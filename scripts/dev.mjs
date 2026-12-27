// `npm run dev`: get the Python side ready, then start the API, and the web app once the API
// answers. Ctrl+C stops both. Works the same on Mac, Linux and Windows.
//
// `npm run dev` signs in against Supabase, so it first loads the settings in `.env`.
// `npm run dev:test` (`--test`) starts both servers in test mode instead: the built-in test
// account, a database file of its own, and no `.env` and no Supabase. Its ports (8200 and
// 5273) are not the ones `npm run dev` (8000 and 5173) or the end-to-end tests (8100 and 5174) use.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import concurrently from 'concurrently';
import { loadSettings } from './load-settings.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const testMode = process.argv.includes('--test');

const DEV_API_PORT = 8000; // the port `npm run dev:api` uses
const TEST_API_PORT = 8200;
const TEST_WEB_PORT = 5273;

/** Test mode, whatever the shell or `.env` holds: the empty settings keep Supabase out of it. */
function enterTestMode() {
  Object.assign(process.env, {
    ACCOUNTABLE_TEST_MODE: '1',
    ACCOUNTABLE_DB: path.join(root, 'data', 'dev-test.db'),
    DATABASE_URL: '',
    SUPABASE_URL: '',
    SUPABASE_PUBLISHABLE_KEY: '',
    UV_NO_ENV_FILE: '1',
  });
}

/** The web app opens the browser, so it starts only once the API can answer a sign-in. */
function afterApi(port, command) {
  const waiter = path.join(root, 'scripts', 'wait-for-api.mjs');
  return `node "${waiter}" ${port} && ${command}`;
}

function servers() {
  if (!testMode) {
    return [
      { command: 'npm run dev:api', name: 'api', prefixColor: 'green' },
      { command: afterApi(DEV_API_PORT, 'npm run dev:web'), name: 'web', prefixColor: 'cyan' },
    ];
  }
  return [
    {
      command: `uv run uvicorn backend.app.main:create_app --factory --port ${TEST_API_PORT} --reload --reload-dir backend`,
      name: 'api',
      prefixColor: 'green',
    },
    {
      // Vite refuses to start beside another dev server of this project unless told to.
      command: afterApi(TEST_API_PORT, `npx vite --port ${TEST_WEB_PORT} --strictPort --bypass-lock`),
      cwd: path.join(root, 'frontend'),
      env: { ACCOUNTABLE_API_PORT: String(TEST_API_PORT) },
      name: 'web',
      prefixColor: 'cyan',
    },
  ];
}

if (testMode) enterTestMode();
else loadSettings();

const sync = spawnSync('uv', ['sync', '--quiet'], { stdio: 'inherit', shell: process.platform === 'win32' });
if (sync.error || sync.status !== 0) {
  console.error('\nCould not set up the Python backend. Install uv (https://docs.astral.sh/uv/), then run `npm run dev` again.');
  process.exit(1);
}

if (testMode) console.log(`\nTest mode: sign in as test@accountable.test with the password test, at http://localhost:${TEST_WEB_PORT}\n`);

const { result } = concurrently(servers(), { killOthersOn: ['failure', 'success'], prefix: 'name' });

result.catch(() => process.exit(1));
