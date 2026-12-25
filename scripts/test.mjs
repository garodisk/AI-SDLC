// `npm test`: run every test suite, even after one fails, then say which
// passed and exit with 1 if any failed. Works the same on Mac, Linux and Windows.
// `--skip-e2e` leaves out the slow end-to-end tests, for `npm run check:quick`.
// The unit test suites also fail if their coverage is under 80%.
import { spawnSync } from 'node:child_process';

const skipE2e = process.argv.includes('--skip-e2e');

const suites = [
  ['API unit tests (pytest)', 'test:api'],
  ['Web type check and unit tests (tsc, Vitest)', 'test:web'],
  ...(skipE2e ? [] : [['End-to-end tests (Playwright in Chrome)', 'test:e2e']]),
];

const results = suites.map(([name, script]) => {
  console.log(`\n=== ${name}: npm run ${script}\n`);
  const run = spawnSync('npm', ['run', script], { stdio: 'inherit', shell: process.platform === 'win32' });
  return { name, passed: !run.error && run.status === 0 };
});

console.log('\n=== Summary\n');
for (const { name, passed } of results) console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}`);
const failed = results.filter((result) => !result.passed).length;
console.log(failed ? `\n${failed} of ${results.length} suites failed.` : `\nAll ${results.length} suites passed.`);
process.exit(failed ? 1 : 0);
