# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Look at what went wrong on this change: the review's findings, what the person corrected and what the checks caught. Also look at what the checks missed: a bug that passed every check and was found only by the review or by hand shows a gap in the checks, so ask whether a check could cover it. Count flaky tests too: a check that failed once and passed on a rerun. Write each one in `docs/STATUS.md` with what is known, and when one fails twice, fix the test (make it wait for what it needs) instead of rerunning it.
2. For a mistake that has happened twice, add the correction to AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md for the person to make. If a tool can catch it, add it to the checks instead.
3. Remove anything out of date.
4. Improve this file, so that the next round makes a better change. Keep this as the last step.
