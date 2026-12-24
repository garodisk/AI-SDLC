// `npm run check`: every check the project has. It runs them all, even after one
// fails, then says which passed and exits with 1 if any failed.
// `npm run check:quick` (`--quick`) is the same without the slow end-to-end tests.
// Works the same on Mac, Linux and Windows.
import { spawnSync } from 'node:child_process';

const quick = process.argv.includes('--quick');

const GITLEAKS_HINT = 'Install gitleaks: https://github.com/gitleaks/gitleaks#installing';

const steps = [
  { name: 'Prettier (frontend)', command: 'npm run format:check -w frontend' },
  { name: 'ESLint (frontend)', command: 'npm run lint -w frontend' },
  { name: 'ruff format (backend)', command: 'uv run ruff format --check backend' },
  { name: 'ruff check (backend)', command: 'uv run ruff check backend' },
  { name: 'tsc (frontend)', command: 'npm run typecheck -w frontend' },
  { name: 'ty (backend)', command: 'uv run ty check backend' },
  { name: 'gitleaks (files)', command: 'gitleaks dir . --no-banner', hint: GITLEAKS_HINT },
  { name: 'gitleaks (history)', command: 'gitleaks git . --no-banner', hint: GITLEAKS_HINT },
  quick
    ? { name: 'Unit tests with coverage', command: 'node scripts/test.mjs --skip-e2e' }
    : { name: 'All tests with coverage (npm test)', command: 'npm test' },
];

const results = steps.map(({ name, command, hint }) => {
  console.log(`\n=== ${name}: ${command}\n`);
  const run = spawnSync(command, { stdio: 'inherit', shell: true });
  const passed = !run.error && run.status === 0;
  if (!passed && hint) console.log(`\n${hint}`);
  return { name, passed };
});

console.log('\n=== Summary\n');
for (const { name, passed } of results) console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}`);
const failed = results.filter((result) => !result.passed).length;
console.log(failed ? `\n${failed} of ${results.length} checks failed.` : `\nAll ${results.length} checks passed.`);
process.exit(failed ? 1 : 0);
