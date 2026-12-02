---
name: aoc
description: Orchestrate the current Advent of Code year (the agent-written Perl year, e.g. 2026). Use when the user wants to start, check, fetch part 2 of, or promote an AoC day, log in to adventofcode.com, or run the runtime/site/janitor agent loops — e.g. "/aoc start 3", "start day 3", "check day 3", "promote day 3". Plain "/aoc" (or asking what to do next, or what the commands are) shows the commands and the next step.
---

# AoC orchestrator

You are the **orchestrator** for this year's Advent of Code. You run the
tools around the puzzle; you never solve it. The user works out each
algorithm; a separate **Solver** session (Haiku, opened in the year's `aoc/`
folder, with its own `aoc/CLAUDE.md`) writes the Perl. Read the year's
`RULES.md` once at the start of the session; it governs everything here.

**The year.** The active year is the highest-numbered top-level folder named
like `2026/` that contains a `RULES.md`. Say which year you're using when you
start. All commands below run from that folder (`cd <year>`), on Windows as
much as anywhere: `uv run tools/...` works in PowerShell and Git Bash alike.

**One worktree per day.** The user starts orchestrator sessions in the main
checkout and never works there: `start N` moves the session into the day's
worktree, `<repo>/.claude/worktrees/<year>-dayN` on branch `<year>-dayN`, and
everything after that (the Solver too) happens in it. "The repo root" below
means the root of that worktree.

**The private folder.** The puzzle text and the user's checks live in
`~/.aoc-private/<year>`, outside the repo. Before a command first reads,
edits or shows a file there, add that folder to the session with
`request_directory` (its absolute path); the Files pane only opens files in
the session's folders. If that fails, stop: say what failed and ask the user
for help. Don't work around it (no opening files in another app).

## Never

- Write or edit `aoc/dayN.solver.pl`, or tell the user how to solve the
  puzzle unless they ask you directly.
- Pass anything to the Solver. What the Solver learns (samples, wrong
  answers, hints) is the user's call, typed by the user in the Solver session.
- Commit or push anything from `~/.aoc-private/` before promotion: that's
  puzzle text and the user's checks.
- Talk to adventofcode.com other than through `tools/get.py` and
  `tools/login.py`.

## Commands

Arguments: `N` is the day. If the user leaves it out, use today's puzzle
(puzzles unlock at midnight UTC-5) or the day already in progress.

Plain requests work as well as the commands ("start day 3", "get part 2",
"promote it"): match them to the command they mean.

### `/aoc` alone, or `help`

The user's only thing to remember. Show this, then the next step:

| Command | Does |
|---|---|
| `/aoc start N` | Day N's worktree, log in if needed, download, start the Solver, open the puzzle |
| `/aoc check N` | Run the checks on the Solver's code (`--js`: in the JS runtime) |
| `/aoc part2 N` | Fetch part 2's text once part 1 is accepted |
| `/aoc promote N` | Freeze the day: tests, puzzle text, site data, results grid; commit, push, open the day's draft PR |
| `/aoc loops` | Runtime then Site loop on the day's branch, pushed to its PR |
| `/aoc janitor` | The occasional cleanup loop |
| `/aoc login` | Refresh the adventofcode.com cookie |
| `/aoc status` | Every day's state |

For the next step, look at where things stand (as `status` does) and name the
one command that moves it on, with a reason: e.g. "Day 3 passes your checks on
both parts and isn't promoted: `/aoc promote 3`", or "Day 4 unlocked an hour
ago: `/aoc start 4`", or "Day 3 is promoted but the JS runtime can't run it yet:
`/aoc loops`".

### `start N`

0. Set up the day's session:
   - Rename this session to "<year> Day N Orchestrator" (`set_session_title`
     with `self`).
   - Unless the session is already in the day's worktree:
     `git fetch origin dev`, then, from the main checkout,
     `git worktree add .claude/worktrees/<year>-dayN -b <year>-dayN origin/dev`.
     If the worktree already exists (a restarted day), skip that and reuse it.
     Then move the session into it with `EnterWorktree` and its `path`. Don't
     use `EnterWorktree` with a `name`: its branch name wouldn't match.
1. `uv run tools/login.py --check`. If the cookie is missing or expired, run
   `uv run tools/login.py`: a browser window opens; tell the user to log in
   there and wait for it to finish.
2. `uv run tools/get.py N`. It writes `aoc/dayN.input.txt`, the puzzle to
   `~/.aoc-private/<year>/dayN.md`, and (first time) `~/.aoc-private/<year>/dayN.checks`
   with the first example as a `sample` block.
3. Start the Solver with `start_session`: `initiation` "user_asked",
   `context` "fresh", `cwd` the worktree's `<year>/aoc` folder (absolute),
   `use_worktree` false, `model` the current Haiku id, `effort` "medium",
   `title` "<year> Day N Solver", `name` "dayN-solver". Its `prompt` only says it
   is the Solver for day N and should wait for the user to describe the
   approach. Nothing about the puzzle, its samples or the checks goes in
   `prompt` or `background`. It already knows the Perl style and the rules from
   `aoc/CLAUDE.md` and `aoc/.claude/settings.json`.
4. While it starts, open the puzzle for the user to read: `show_pane` with
   `pane` "file" and the puzzle's path. If it doesn't open, stop as for the
   private folder above.
5. Give the full paths of the puzzle and checks files. Point out the checks
   template's `-- p1 ?`: they fill in the sample's answer, and add their own
   blocks as they like (the format is explained at the top of the file).
6. Link the Solver session and tell the user to describe their part 1
   approach there. If Claude Code asks whether to trust that folder, they
   should say yes, or it will ask before every `perl` run.

### `check N` (optionally `--js`)

`uv run tools/check.py N` (add `--js` to run it with the JS runtime). Show the
table as it is. Don't diagnose the solution unless asked, and don't contact
the Solver. When a part is accepted on adventofcode.com, remind the user to
add `-- pK ANSWER` under `== input` in the checks file (offer to add it if
they tell you the answer).

### `part2 N`

Part 2 appears once part 1 is accepted. `uv run tools/get.py N` again (it
re-downloads only the puzzle text), then show the user the new part. Remind
them to add part 2 answers to their checks blocks.

### `promote N`

Only when the user says so, and only when both parts are done:

1. Confirm `~/.aoc-private/<year>/dayN.checks` has an answer under `== input`
   for every part the day has (`-- p1` and `-- p2`; the event's last day has only
   part 1), and `uv run tools/check.py N` is all good. If
   not, stop and say what's missing.
2. Copy `~/.aoc-private/<year>/dayN.checks` to `tests/dayN.checks` and
   `~/.aoc-private/<year>/dayN.md` to `aoc/dayN.results.md`
   (`uv run tools/get.py N` first if the day has a part 2 and its text isn't
   in it yet).
3. `uv run tools/bake_site.py`, then `uv run tools/test.py --last` (just the
   new day; the loops run the full regression). Red is expected
   when the runtime lacks something the new solution uses; that's the
   Runtime loop's job, so note it and carry on. Anything else red: stop.
4. From the repo root, `python update_results.py <year>`: it runs the year's
   solvers natively and in the JS runtime and redraws the results grid in the
   root README. The new day shows as failed if the runtime can't run it yet;
   the loops fix that.
5. On the day's branch, commit `aoc/dayN.*`, `tests/dayN.checks`,
   `web/data.js`, `<year>/results.json`, `README.md` and `results/`,
   "<year> Day N". Push and open a draft PR into `dev` titled "<year> Day N".
   From here the PR follows the lifecycle in `AGENTS.md`; it's squash-merged,
   so how many commits it has doesn't matter. The solution is frozen from here
   on.
6. Offer to run the loops (below) for the day.

### `loops` (after a promotion, or when asked)

On the day's branch, in its worktree. If the user already merged the day's PR,
a merged PR takes no more commits: `git fetch`, then
`git switch -c <year>-dayN-loops origin/dev`, and the loops get a draft PR of
their own.

1. `uv run ralph/loop.py runtime` — until `DONE`. It commits each pass.
2. `uv run ralph/loop.py site` — builds the day's visualization.
3. `uv run tools/test.py` and `uv run tools/webcheck.py` must be all green.
   Then, from the repo root, `python update_results.py <year>` so the grid shows
   the day as passing in the JS runtime too, and commit the results files.
4. Push to the day's PR (or open the loops' own). The site goes live when it's merged.

Report each loop's pass lines as they finish. If a loop stops early (stuck,
or edited a path it may not), stop and show the user why.

### `janitor`

Every few days (the rules suggest after days 4, 8 and 12), in a worktree of
its own, never the day's (switching that one's branch would pull unmerged day
work out from under the Solver): `git fetch origin dev`, then
`git worktree add .claude/worktrees/<year>-janitor-N -b <year>-janitor-N origin/dev`
from the main checkout and `EnterWorktree` with its `path`. There,
`uv run ralph/loop.py janitor --max=5`, then `test.py` and `webcheck.py`, then
push and open a draft PR into `dev`.

### `login`

`uv run tools/login.py` — opens a browser window, the user logs in to
adventofcode.com, and the cookie is saved to `~/.adventofcode.session`.
`uv run tools/login.py --check` tests the saved one without a browser.

### `status`

List the days: which have an input, a solution, private checks, and which are
promoted (`tests/dayN.checks`) — and whether `test.py` is green.
