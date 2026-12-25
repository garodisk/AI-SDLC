// Run with: node --test .claude/hooks/
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { touchesSecretsFile } from './block-env-edits.mjs';

const bash = (command) => ({ tool_name: 'Bash', tool_input: { command } });
const file = (tool_name, path) => ({ tool_name, tool_input: { file_path: path } });

const COMMIT_MESSAGE_ABOUT_ENV = `git commit -F - <<'EOF'
Harness: hooks

\`npm install\` sets them up. A hook blocks any edit to .env and .env.local, and
tools such as cp, mv, rm and tee that write to them. Run: sed -i s/a/b/ .env
EOF`;

const blocked = [
  file('Edit', '/repo/.env'),
  file('Write', '.env'),
  file('MultiEdit', 'sub/dir/.env'),
  file('Edit', '/repo/.env.local'),
  file('Edit', '/repo/.env.production'),
  file('Edit', 'C:\\repo\\.env'),
  { tool_name: 'NotebookEdit', tool_input: { notebook_path: '/repo/.env' } },
  bash('echo "KEY=1" >> .env'),
  bash('echo KEY=1 > .env'),
  bash('echo hi > ".env"'),
  bash('echo hi 2> .env'),
  bash('ls && echo x >> .env'),
  bash('cat < in.txt > .env'),
  bash('cat <<EOF > .env\nKEY=1\nEOF'),
  bash('printf x | tee .env'),
  bash("sed -i 's/a/b/' .env"),
  bash('sed --in-place s/a/b/ .env'),
  bash('perl -pi -e s/a/b/ .env'),
  bash('cp .env.example .env'),
  bash('cp .env /tmp/backup'), // a copy is treated as a write: cp doesn't say which side it reads
  bash('rm -f .env'),
  bash('mv .env.bak .env'),
  bash('FOO=1 BAR=2 rm .env'),
  bash('env FOO=1 rm .env'),
  bash('sudo rm .env'),
  bash('echo $(rm .env)'),
  bash('cd app && dd if=/dev/null of=.env'),
];

const allowed = [
  file('Edit', '/repo/.env.example'),
  file('Edit', '/repo/src/environment.ts'),
  file('Edit', '/repo/docs/dotenv.md'),
  file('Write', '/repo/.gitignore'),
  file('Read', '/repo/.env'), // reading is for the permission rules
  bash(COMMIT_MESSAGE_ABOUT_ENV),
  bash('git commit -m "Block edits to .env and run npm install"'),
  bash('echo "remember: never rm .env" > notes.txt'),
  bash('echo ".env" >> .gitignore'),
  bash("echo '.env' | tee .gitignore"),
  bash('git check-ignore .env'),
  bash('ls -la .env'),
  bash('cat .env'),
  bash('cat < .env > copy.txt'),
  bash('grep -rn ".env" src | head'),
  bash("sed -n 's/a/b/p' .env"),
  bash("sed -i 's/a/b/' frontend/src/app.ts"),
  bash('rm -rf node_modules/.cache'),
  bash('cp .env.example /tmp/example-copy'),
  bash('npm run check:quick'),
  bash(''),
];

for (const call of blocked) {
  test(`blocks ${JSON.stringify(call.tool_input).slice(0, 90)} (${call.tool_name})`, () => {
    assert.equal(touchesSecretsFile(call), true);
  });
}

for (const call of allowed) {
  test(`allows ${JSON.stringify(call.tool_input).slice(0, 90)} (${call.tool_name})`, () => {
    assert.equal(touchesSecretsFile(call), false);
  });
}

test('run as a hook, a blocked call exits with 2 and says why on stderr', () => {
  const hook = fileURLToPath(new URL('./block-env-edits.mjs', import.meta.url));
  const run = spawnSync('node', [hook], { input: JSON.stringify(file('Edit', '.env')), encoding: 'utf8' });
  assert.equal(run.status, 2);
  assert.match(run.stderr, /Blocked: .env holds secrets/);
});

test('run as a hook, an allowed call exits with 0 and stays quiet', () => {
  const hook = fileURLToPath(new URL('./block-env-edits.mjs', import.meta.url));
  const run = spawnSync('node', [hook], { input: JSON.stringify(file('Edit', 'src/app.ts')), encoding: 'utf8' });
  assert.equal(run.status, 0);
  assert.equal(run.stderr, '');
});
