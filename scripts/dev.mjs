// `npm run dev`: get the Python side ready, then start the API and the web app
// together. Ctrl+C stops both. Works the same on Mac, Linux and Windows.
import { spawnSync } from 'node:child_process';
import concurrently from 'concurrently';

const sync = spawnSync('uv', ['sync', '--quiet'], { stdio: 'inherit', shell: process.platform === 'win32' });
if (sync.error || sync.status !== 0) {
  console.error('\nCould not set up the Python backend. Install uv (https://docs.astral.sh/uv/), then run `npm run dev` again.');
  process.exit(1);
}

const { result } = concurrently(
  [
    { command: 'npm run dev:api', name: 'api', prefixColor: 'green' },
    { command: 'npm run dev:web', name: 'web', prefixColor: 'cyan' },
  ],
  { killOthersOn: ['failure', 'success'], prefix: 'name' },
);

result.catch(() => process.exit(1));
