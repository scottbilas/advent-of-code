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
  Rename auto-generated session branches (e.g. `ccr-…`) before the first push.
- Pushing a new branch opens a draft PR summarizing the intent. Update the description to reflect the
  current state when it leaves draft.
- Copilot reviews every push to a non-draft PR, so batch a task's commits into one push.
- After pushing to a non-draft PR, watch for Copilot comments and address them. Addressing isn't
  necessarily agreeing: discuss with the user unless it's a simple change you strongly agree with.
- Don't commit files that running solvers regenerates (e.g. 2018's images) or timing-only churn.
