# Agent instructions

Advent of Code solutions, one folder per year, in several languages. `TESTING.md` says how to run each year.

- Don't change puzzle solutions, samples or recorded answers without asking. Test code is fair game.
- Prefer the smallest fix. Before writing infrastructure, ask whether the need is real (e.g. make a check
  helper fail loudly rather than parse its output; LINQPad solvers run with `lprun` on Windows, not an
  emulator).
- Comments only for surprising things and motivations. Never restate the code.
- Remove dead code and leftovers when the design changes.
- A test that fails because of its solver is a strict expected failure with the reason. Slow ones are
  skipped unless `AOC_SLOW=1`.
- Commit in reasonable groupings (per year or topic), on a descriptively named branch, one PR per feature.
- Don't commit files that running solvers regenerates (e.g. 2018's images) or timing-only churn.
