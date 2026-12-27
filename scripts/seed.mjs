// `npm run seed`: put the sample data back. Python doesn't read `.env`, so the settings in it
// are loaded here first, the way `npm run dev` does. A Supabase database asks for a "yes" on the
// keyboard before anything is replaced, so the command shares this terminal. Works the same on
// Mac, Linux and Windows.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSettings } from './load-settings.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

loadSettings();

const run = spawnSync('uv', ['run', 'python', '-m', 'backend.app.seed', ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
if (run.error) {
  console.error('\nCould not start the reset. Install uv (https://docs.astral.sh/uv/), then run `npm run seed` again.');
  process.exit(1);
}
process.exit(run.status ?? 1);
