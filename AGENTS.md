# Agent instructions

Advent of Code solutions, one folder per year, in several languages. `TESTING.md` says how to run each year.

- Don't change puzzle solutions, samples or recorded answers without asking. Test code is fair game.
- Prefer the smallest fix. Before writing infrastructure, ask whether the need is real (e.g. make a check
  helper fail loudly rather than parse its output; LINQPad solvers run with `lprun` on Windows, not an
  emulator).
- No byte order marks in any file. `.githooks/pre-commit` rejects them; enable it per clone with
  `git config core.hooksPath .githooks`.
- Generated `*.gen.cs` files come from their `.tt` template: edit the template and regenerate with
  `t4 <name>.tt` (`dotnet tool install -g dotnet-t4`), never the output.
- Comments only for surprising things and motivations. Never restate the code.
- Remove dead code and leftovers when the design changes.
- A test that fails because of its solver is a strict expected failure with the reason. Slow ones are
  skipped unless `AOC_SLOW=1`.
- **Worktrees.** Make every worktree this way, whoever asks for it: the user, a skill such as `/aoc`, or
  another session's brief. Don't use `EnterWorktree` or the app's own worktree option (`use_worktree`):
  both pick random names, and after `EnterWorktree` the app still shows the main checkout as the
  session's folder.
  1. Pick a slug: a short readable name for the work (e.g. `dependabot-combo`), used for both the folder
     and the branch. If the caller gives one (e.g. `/aoc`'s `2026-day3`), use it. If the request doesn't
     say enough to pick a good one, ask about the problem first.
  2. Retitle the chat `↳ <what it's for>` (see Session titles).
  3. `git fetch`, then `git worktree add --no-track .claude/worktrees/<slug> -b <slug> origin/dev`, run
     from the main checkout (the first line of `git worktree list`). Use another base only if the user
     names one (don't ask). `--no-track` keeps the branch from tracking `origin/dev`. Its first push is
     `git push -u origin <slug>`. If the worktree already exists (e.g. a restarted day), reuse it.
  4. `change_directory` with the worktree's absolute path. The session only moves there when the turn
     ends, so stop: report the path, branch and base commit, and ask the user to say "continue". Do
     nothing else this turn.

  To give the work its own new session instead: do steps 1 and 3 here, then `start_session` with `cwd`
  the worktree's absolute path, `use_worktree` false, and a title starting with `↳ `.
- **Session titles.** A session working in a worktree has a title starting with `↳ `. Keep that prefix
  first whenever the title changes, whoever changes it (e.g. `↳ 2026 Day 3 Orchestrator`,
  `↳ done: Worktree rules`).
- Commit in reasonable groupings (per year or topic), on a descriptively named branch, one PR per feature.
  PR lifecycle:
  1. Rename auto-generated session branches (e.g. `ccr-…`), commit, push, and open a draft PR
     summarizing the intent.
  2. While it's a draft, iterate freely: commit and push without asking.
  3. When the user says to take it out of draft ("ship it", "complete the PR", ...), update the
     description to the current state, mark it ready for review, request a Copilot review
     (`gh pr edit <n> --add-reviewer @copilot`; it doesn't review on its own when a draft becomes ready)
     and start watching the PR.
  4. Copilot reviews every push to a non-draft PR, so batch a task's commits into one push. A force-push
     (e.g. after a rebase or retarget) doesn't get one on its own, so request it again. Address
     its comments, which isn't necessarily agreeing: discuss with the user unless it's a simple change
     you strongly agree with. PR subscriptions can miss a Copilot review with no inline comments, so
     after each push also poll for its review (every ~30s, up to ~15 min) and report it promptly.
  5. When the user says to merge: check that everything is done, all review threads are resolved and
     nothing in the chat is a lingering todo or a decision/action for the user. Then squash-merge, confirm it
     went through, and prefix the session title with "done: " (after any `↳ `). Locally, `git fetch`, then
     `git switch --detach origin/dev` and `git branch -D <branch>` (`-D` because a squash-merged branch
     doesn't look merged; detach first because a worktree can't delete the branch it has checked out).
     Then ask the user whether the session is done; on yes, archive it. Archiving removes only worktrees
     the app made. For one made as above, first give the user `git worktree remove <path>` to run from
     the main checkout once the session is archived.

  The user often just says "go". If it's unclear which step that means, don't guess: list the
  candidate next steps, each with the exact phrase to say.
- A year folder with its own `RULES.md` (2026 on) follows it where it differs from this file: e.g. 2026 runs each
  day in its own worktree and branch (`2026-dayN`), with one PR per day.
- When you can't do something yourself (e.g. delete a branch), give the user the exact command to do it.
- Don't commit files that running solvers regenerates (e.g. 2018's images) or timing-only churn.
