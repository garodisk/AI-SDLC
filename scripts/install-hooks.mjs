// Runs on `npm install` (the `prepare` script): set up the git hooks in lefthook.yml.
// Without a git repository, as in a deploy, there is nothing to set up.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

if (!existsSync('.git')) process.exit(0);

const run = spawnSync('npx', ['--no-install', 'lefthook', 'install'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
process.exit(run.status ?? 1);
