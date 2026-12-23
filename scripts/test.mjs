// `npm test`: run every test suite, even after one fails, then say which
// passed and exit with 1 if any failed. Works the same on Mac, Linux and Windows.
import { spawnSync } from 'node:child_process';

const suites = [
  ['API unit tests (pytest)', 'test:api'],
  ['Web type check and unit tests (tsc, Vitest)', 'test:web'],
  ['End-to-end tests (Playwright in Chrome)', 'test:e2e'],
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
