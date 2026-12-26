// Run with: node --test .claude/hooks/
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { reviewerRefusal } from './reviewer-read-only.mjs';

const bash = (command) => ({ tool_name: 'Bash', tool_input: { command } });

const allowed = [
  'git diff main...HEAD',
  'git diff --stat main...HEAD -- frontend/src',
  'git --no-pager log --oneline main..HEAD',
  'git log -p -S"settings" --since=2.days',
  'git show HEAD:docs/spec.md',
  'git show 0b27bf4 --stat',
  'git status --short',
  'git branch --show-current',
  'git branch -a',
  'git grep -n "useStoredTheme" -- frontend',
  'git grep -n --untracked --exclude-standard theme',
  'git ls-files --others --exclude-standard',
  'git blame -L 1,20 backend/app/main.py',
  'git rev-parse --abbrev-ref HEAD',
  'grep -n "theme" docs/spec.md',
  'grep -n -i "dark mode" docs/spec.md docs/STATUS.md',
  'grep -c theme frontend/src/styles/tokens.css',
  'cat docs/REVIEW.md',
  'cat .env.example',
  'head -50 docs/spec.md',
  'ls -la docs/changes',
  'find frontend/src -name "*.test.tsx"',
  'wc -l docs/spec.md',
  'git diff main...HEAD | head -200',
  'git log --oneline | grep -i dark | wc -l',
  'git diff main...HEAD 2>&1 | head',
  'git diff main...HEAD 2>/dev/null',
  'git diff main...HEAD &>/dev/null',
  'git status && git log -1',
  'echo "== spec ==" ; cat docs/spec.md',
  'grep -n "a > b" docs/spec.md',
  "grep -n '$(date)' docs/spec.md",
  'diff docs/spec.md docs/spec.md',
];

const refused = [
  // Writing a file
  'echo hi > docs/spec.md',
  'echo hi >> docs/spec.md',
  'git diff > out.patch',
  'git diff 2> errors.txt',
  'git diff &> out.txt',
  'git diff >& out.txt',
  'cat docs/spec.md | tee copy.md',
  'git diff --output=out.patch',
  'git diff --output out.patch',
  'git diff --outp=out.patch',
  'git log -p --output=log.txt',
  'sed -i s/a/b/ docs/spec.md',
  'sort -o out.txt docs/spec.md',
  'cp docs/spec.md /tmp/spec.md',
  'mv a b',
  'rm -rf node_modules',
  'touch new.txt',
  'mkdir out',
  'find . -name "*.md" -delete',
  'find . -exec rm {} ;',
  'find . -type f -fprint out.txt',
  // Changing git
  'git commit -m x',
  'git add .',
  'git checkout main',
  'git switch main',
  'git reset --hard',
  'git stash',
  'git merge main',
  'git push',
  'git fetch',
  'git branch new-branch',
  'git branch -D subagents',
  'git branch -m other',
  'git -c core.pager=sh log',
  'git config user.name x',
  'git',
  // Running something else
  'npm run check',
  'npm test',
  'node scripts/check.mjs',
  'python -c "print(1)"',
  'uv run pytest',
  'curl https://example.com',
  'bash -c "rm -rf ."',
  'sh script.sh',
  'xargs rm',
  'git grep -Oless theme',
  'git grep -nOless theme',
  'git grep --open-files-in-pager=less theme',
  'git diff --ext-diff',
  'git log --textconv',
  'FOO=1 git diff',
  'for f in a b; do rm $f; done',
  // Hiding a command in another
  'cat $(echo docs/spec.md)',
  'cat `echo docs/spec.md`',
  'echo "$(rm -rf .)"',
  'diff <(rm a) b',
  'git diff; rm -rf .',
  'git diff && rm -rf .',
  'git diff | sh',
  'git diff || touch x',
  'git diff\nrm -rf .',
  'cat <<EOF\n$(rm -rf .)\nEOF',
  'echo "unclosed',
  '',
  // The secrets file
  'cat .env',
  'cat ./.env',
  'cat /repo/.env',
  'cat .env.local',
  'cat .env.production',
  'head -5 .env',
  'grep KEY .env',
  'grep KEY < .env',
  'cat < .env',
  'git show HEAD:.env',
  'git grep -n KEY -- .env',
  'grep -r KEY .',
  'grep -rn KEY frontend',
  'grep -R KEY .',
  'grep --recursive KEY .',
  'egrep -ir KEY .',
  'git grep --untracked KEY',
  'git grep --no-index KEY',
];

test('lets a command that only reads run', () => {
  for (const command of allowed) {
    assert.equal(reviewerRefusal(bash(command)), null, `should run: ${command}`);
  }
});

test('refuses everything else', () => {
  for (const command of refused) {
    assert.notEqual(reviewerRefusal(bash(command)), null, `should be blocked: ${command}`);
  }
});

test('leaves the other tools alone', () => {
  assert.equal(reviewerRefusal({ tool_name: 'Read', tool_input: { file_path: 'docs/spec.md' } }), null);
});

test('says why, so the reviewer can try something else', () => {
  assert.match(reviewerRefusal(bash('git commit -m x')), /git commit/);
  assert.match(reviewerRefusal(bash('echo hi > a.txt')), /a\.txt/);
  assert.match(reviewerRefusal(bash('grep -r KEY .')), /git grep/);
});

test('as a hook it exits 2 with a message when it blocks, and 0 when it allows', () => {
  const script = fileURLToPath(new URL('./reviewer-read-only.mjs', import.meta.url));
  const run = (command) =>
    spawnSync('node', [script], { input: JSON.stringify(bash(command)), encoding: 'utf8' });
  const blocked = run('git commit -m x');
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /^Blocked: the reviewer only runs commands that read/);
  assert.equal(run('git diff main...HEAD').status, 0);
});
