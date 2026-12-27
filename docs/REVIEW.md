# Review policy

Every change is reviewed against this policy before it merges. The reviewer reports its findings and doesn't change any code.

## Passes

Make a separate pass over every change for each of these:

- **Bugs:** the code does what it's meant to, including when something goes wrong. The tests run on SQLite and the app runs on Postgres, so read any code that touches the database for what differs, because the tests can't show it: the type an aggregate returns (a sum over a `bigint` comes back from Postgres as a `Decimal`, not an `int`), column sizes, case and collation, and the time zone of the server (store times in UTC).
- **Security:** no secrets or personal data are exposed, and nobody can do what they shouldn't.
- **Matches the spec and plan.md:** the change does what the spec and the change's `plan.md` in `docs/changes/<branch name>/` say, with nothing missing and nothing extra. The spec is `docs/spec.md` and the area files in `docs/specs/` that the change touches, found through the index in `docs/spec.md`. Every spec file the change affects must be updated in the same change, and the index too if there's a new area.
- **Not in the spec:** flag any code that neither `docs/spec.md` nor the area file for its area in `docs/specs/` describes.
- **Standards:** the change follows `docs/STANDARDS.md`.

## Important

An Important finding must be fixed before the change merges. A finding is Important if the change breaks behavior that should work, leaks data or breaks a rule in AGENTS.md.

## Nits

A nit is a small point, such as style or naming, that doesn't block the merge. Report at most five per review.