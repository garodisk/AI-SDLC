// `npm start`: build the frontend, then run the one service that serves the built app and the
// API, on this computer at http://127.0.0.1:8000 (`PORT` picks another port). Ctrl+C and SIGTERM
// stop it. Works the same on Mac, Linux and Windows. Render runs uvicorn itself (render.yaml).
//
// It never switches test mode on. Only the caller's environment can (`ACCOUNTABLE_TEST_MODE`),
// and `.env` never does.
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSettings } from './load-settings.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const shell = process.platform === 'win32';

function fail(message) {
  console.error(`\n${message}`);
  process.exit(1);
}

function buildFrontend() {
  const build = spawnSync('npm', ['run', 'build', '-w', 'frontend'], { cwd: root, stdio: 'inherit', shell });
  if (build.error || build.status !== 0) {
    fail('Could not build the frontend, so nothing was started. Fix what it printed above, then run `npm start` again.');
  }
}

function startService(port) {
  const service = spawn(
    'uv',
    ['run', 'uvicorn', 'backend.app.main:create_app', '--factory', '--host', '127.0.0.1', '--port', port],
    { cwd: root, stdio: 'inherit', shell },
  );
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => service.kill(signal));
  service.on('error', () => fail('Could not start the service. Install uv (https://docs.astral.sh/uv/), then run `npm start` again.'));
  service.on('exit', (code) => process.exit(code ?? 1));
}

const port = process.env.PORT ?? '8000';
if (!/^\d+$/.test(port)) fail('PORT must be a number.');

loadSettings();
buildFrontend();
startService(port);
