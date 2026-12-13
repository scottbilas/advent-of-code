# Agent instructions

Advent of Code solutions, one folder per year, in several languages. `TESTING.md` says how to run each year.

- Don't change puzzle solutions, samples or recorded answers without asking. Test code is fair game.
- Prefer the smallest fix. Before writing infrastructure, ask whether the need is real (e.g. make a check helper fail loudly rather than parse its output; LINQPad solvers run with `lprun` on Windows, not an emulator).
- No byte order marks in any file. `.githooks/pre-commit` rejects them; enable it per clone with `git config core.hooksPath .githooks`.
- Don't hard-wrap markdown: each paragraph or list item goes on one line, and the viewer soft-wraps it. Hard wraps stair-step on narrow monitors.
- Generated `*.gen.cs` files come from their `.tt` template: edit the template and regenerate with `t4 <name>.tt` (`dotnet tool install -g dotnet-t4`), never the output.
- Comments only for surprising things and motivations. Never restate the code.
- Remove dead code and leftovers when the design changes.
- A day's original solution always keeps its own commit. The optimized form is a separate commit, ahead of any visualization. Cleaning up history keeps them apart.
- A test that fails because of its solver is a strict expected failure with the reason. Slow ones are skipped unless `AOC_SLOW=1`.
- **Session titles.** Set or change a session's title only with the `chat-title` skill (`.claude/skills/chat-title/`), whoever asks for it. Its `markers.md` defines the trait markers around the title (e.g. `↳ ✓ Worktree rules`).
- A year folder with its own `RULES.md` (2026 on) follows it where it differs from this file.
- When you can't do something yourself, give the user the exact command to do it.
- Don't commit files that running solvers regenerates (e.g. 2018's images) or timing-only churn.
- Never read `2026/private/` (unsolved puzzles and the user's checks) except as the `/aoc` skill says.

## How we work

Everything is local. Three levels; the first unless the user asks for another.

1. **Dev, the default.** Work and commit directly on `dev` in the main checkout, in reasonable groupings, without asking. Push only when the user says. Before any push, remind the user that local commits get cleaned up first (mistakes dropped, redundant ones folded together) and ask how they want that done.
2. **A worktree, only when the user asks** (e.g. "move this to a worktree"): its own branch, squash-merged into `dev` when done. The Orchestrator makes, lands and removes it: follow the `orchestrator` skill. Never offer this level.
3. **A pull request.** Not defined yet. Only if the user asks; never offer it.

Several sessions share the main checkout, so there:

- Commit only what this session changed: `git add -- <its new files>`, then `git commit -- <all its paths>`. Never `git add -A`, `git add .`, `commit -a` or a bare `git commit`: the index is shared.
- Before committing, look at each path's diff. If it has a change this session didn't make, or you can't tell, stop and ask.
- Never stash, reset, restore or delete changes that aren't this session's, never take the main checkout off `dev`, and never delete `.git/index.lock` (if one blocks you, wait and retry).
- Don't offer or start new sessions, and give follow-ups as plain text. The only sessions started on purpose are the Orchestrator and the 2026 Solver.

**The Orchestrator** is one long-lived session in the main checkout, titled `Orchestrator`, running the `orchestrator` skill. Only it makes, lands and removes worktrees, deletes branches and archives sessions. Other sessions ask it by `SendMessage`, quoting the user's words. These requests are the user's standing instruction, set here: act on them as the skill says.
