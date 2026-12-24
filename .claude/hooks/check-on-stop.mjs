// Claude Code Stop hook: when the agent finishes a turn, run `npm run check:quick`.
// If it fails, block the stop once and send the failures back to be fixed.
// Claude Code sets `stop_hook_active` when it is already continuing because of a
// stop hook, so the second stop is always allowed: this can never loop.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const MAX_SECTION_LINES = 120;
const MAX_REPORT_CHARS = 15_000;

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
if (input.stop_hook_active) process.exit(0);

const run = spawnSync('npm run check:quick', {
  shell: true,
  cwd: process.env.CLAUDE_PROJECT_DIR ?? input.cwd,
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
  env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
});
if (!run.error && run.status === 0) process.exit(0);

const COLOUR_CODES = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');
const withoutColours = (text) => text.replace(COLOUR_CODES, '');

/** The output of each step, by the step's name, from the `=== name: command` headings. */
function sectionsByStep(lines, stepNames) {
  const headings = stepNames
    .map((name) => ({ name, at: lines.findIndex((line) => line.startsWith(`=== ${name}:`)) }))
    .filter(({ at }) => at >= 0)
    .sort((a, b) => a.at - b.at);
  return Object.fromEntries(
    headings.map(({ name, at }, index) => [name, lines.slice(at, headings[index + 1]?.at)]),
  );
}

function shortened(lines) {
  if (lines.length <= MAX_SECTION_LINES) return lines;
  return [...lines.slice(0, 40), '[…]', ...lines.slice(-(MAX_SECTION_LINES - 41))];
}

function failureReport(output) {
  const lines = output.split('\n');
  const summaryAt = lines.lastIndexOf('=== Summary');
  const steps = lines.slice(summaryAt + 1).flatMap((line) => {
    const [, status, name] = /^(PASS|FAIL) {2}(.+)$/.exec(line) ?? [];
    return status ? [{ status, name }] : [];
  });
  const failed = steps.filter(({ status }) => status === 'FAIL').map(({ name }) => name);
  if (summaryAt < 0 || failed.length === 0) return lines.slice(-100).join('\n');
  const sections = sectionsByStep(lines, steps.map(({ name }) => name));
  const details = failed.map((name) => shortened(sections[name] ?? []).join('\n'));
  return `Failed: ${failed.join(', ')}\n\n${details.join('\n\n')}`;
}

const report = failureReport(withoutColours(`${run.stdout ?? ''}\n${run.stderr ?? ''}`));
const reason = [
  '`npm run check:quick` failed. Fix what it reports, then finish.',
  '(This hook blocks once, so the next stop is allowed whatever the result.)',
  '',
  report.slice(0, MAX_REPORT_CHARS),
].join('\n');
console.log(JSON.stringify({ decision: 'block', reason }));
