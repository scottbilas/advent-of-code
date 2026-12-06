# AoC 2026: The Rules

The plan for this year, written before day 1. These rules are fixed for the year. If one turns out to be wrong, change it here in its own commit and say why. Don't just drift away from it.

## The idea

- **I solve every puzzle.** AI writes all the code.
- AI never sees a puzzle statement, sample answers or my checks until I've solved both parts. The one exception is the Extractor, which copies the puzzle's examples into my checks and tells no one what they are.
- Solutions are written in **Perl**.
- The **web harness** runs every solved day in the browser, using a **Perl interpreter written in JavaScript**. The AI builds that interpreter one feature at a time, adding only what solved days need. No WebPerl and no existing Perl-to-JS projects.
- It's meant to be fun.

## Roles

Everything runs on my Windows machine. The cloud is only where the site is hosted.

| Role | Where | Does | Never |
|---|---|---|---|
| **Me** | — | Reads the puzzle, works out the algorithm, writes the checks, decides when a part is solved and when a day gets promoted | Hand-writes code (barring emergencies; see Exceptions) |
| **Orchestrator** | Claude Code session started in the main checkout, which moves into the day's worktree (`.claude/worktrees/2026-dayN`, branch `2026-dayN`), following the `/aoc` skill (`.claude/skills/aoc/`) | Runs everything around the puzzle: login, `get`, `check`, promotion, the agent loops | Writes solution code; passes anything to the Solver |
| **Solver** | Claude Code session in `2026/aoc/` (Haiku, medium effort), briefed by `aoc/CLAUDE.md` and fenced in by `aoc/.claude/settings.json` | Turns what I describe into Perl. Runs its own tests and `blind-check` after every change until they're green, then reports; runs the real input when I ask | Reads puzzle text, checks or input data; visits adventofcode.com; tunes code to pass tests it can't see |
| **Extractor** | One-shot subagent of the orchestrator (Sonnet, medium effort), run by `start` and `part2` | Copies the puzzle's examples and the answers it states into my checks file, then reports "done" and the block names | Reports inputs or answers; touches answers I filled in; talks to the Solver |
| **Runtime** | Ralph loop (`ralph/loop.py runtime`), run by the orchestrator | Extends the JS interpreter until every promoted day matches native Perl | Edits solutions, checks or answers |
| **Site** | Ralph loop (`site`) | Builds the web harness and per-day visualizations | Edits solutions, checks or answers |
| **Janitor** | Ralph loop (`janitor`), every few days (after days 4, 8, 12) | Simplifies and shrinks the runtime and site; removes drift and dead code | Changes behavior: all tests must stay green |

Default model for the agents: Haiku at medium effort. I can change this per role.

Solving and the fun part (interpreter, website) meet in a single **promote** commit (below).

## Daily flow

I talk to the orchestrator in plain words or `/aoc` commands; it runs the tools.

1. **Start** (`/aoc start N`). It renames itself "↳ 2026 Day N Orchestrator" and moves into the day's worktree, leaving the main checkout alone; that takes effect when its turn ends, so I say "continue". Then it checks my adventofcode.com login (`tools/login.py`, which opens a browser window for me if the cookie has expired), then runs `get.py N`: `aoc/dayN.input.txt` into the repo, the puzzle text into my private folder as `~/.aoc-private/2026/dayN.md`, never into the repo, and the first time a starter `dayN.checks` there. It shows me the puzzle, then the Extractor adds the puzzle's examples to my checks, and it starts the Solver session ("↳ 2026 Day N Solver") in the worktree's `aoc/`.
2. **Solve.** I describe the approach in the Solver session, and it writes `aoc/dayN.solver.pl`, checking itself with `blind-check` until it's green or stuck. `/aoc check N` shows me my checks with their values; I pass on to the Solver whatever I choose. `/aoc part2 N` fetches part 2 once part 1 is in, and the Extractor adds part 2's examples and answers.
3. **Promote** (`/aoc promote N`, only when I say). My checks go to `tests/dayN.checks`, the puzzle text to `aoc/dayN.results.md`, the site data is rebaked, `update_results.py` redraws the results grid, and it's committed on the day's branch, `2026-dayN`, with a draft pull request into `dev` ("2026 Day N"). From then on the solution is **frozen**.
4. **Loops** (`/aoc loops`). On the same branch: the Runtime loop fixes the interpreter until day N and every earlier day pass, then the Site loop adds the day's visualization. They push to the day's pull request; I squash-merge it, which deploys. If I merge before the runtime catches up, the site shows that day's `unsupported …` error, which is fine, and the loops go on a new branch, `2026-dayN-loops`, with their own pull request.
5. **Janitor** (`/aoc janitor`, occasionally). Cleans up on its own branch and pull request.

Days can lag behind on the site. Solving never waits for the loops.

## Keeping the tests away from the Solver

My checks change as I work toward an answer, and I don't want the agent quietly changing code to keep them passing. So:

- Checks for unsolved days live **outside the repo**, in `~/.aoc-private/2026/dayN.checks`. Puzzle text goes in the same folder.
- `check N` is **my** command (the orchestrator runs it for me). The Solver doesn't run it.
- `blind-check N` (`tools/blind_check.py`) is the Solver's. It runs every block of my checks, the real input included, and prints only `ok`, `FAIL`, `no answer`, `error` or `timeout` per block and part: never inputs, answers or stderr. A time limit per block (10s by default) stops a brute force that would stall on the real input. The Solver runs it after every change and reports to me when it's green or stuck. A failing block means re-reading my description for a real bug, never trial changes to make it flip; after two failed attempts at one block it asks me. Beyond that, what it learns about a failure is whatever I choose to tell it.
- The Solver never reads input data, the real input or samples, and works only from my description of the format. It runs the real input only when I ask for its answers.
- The Solver may keep its own tests in `aoc/dayN.solver.t`: small cases it works out from my description to check its assumptions and find its own bugs, never from numbers I report. They're committed with the solution. Only the repo-wide run, `test --all`, runs them (natively, untimed). The orchestrator, `check`, the loops and the site care only about the solution.
- Enforcement: the Solver's session starts in `aoc/`, and `aoc/.claude/settings.json` denies it reads of `~/.aoc-private`, `tests/`, the tools, the input and the puzzle text, and allows exactly one tool command, `blind-check`. **Setup test:** on the first real day, ask the Solver to read those and make sure it can't.

### Checks file format

One plain-text file per day, easy to edit by hand while solving:

```
== sample            # a block named "sample"; the lines after it are the input
3-5
10-14

1
5
-- p1 3              # expected answers for this block
-- p2 14

== sample-edge       # as many blocks as I like
...
-- p2 7

== input             # the special name "input" means aoc/dayN.input.txt
-- p1 681
-- p2 348820208020395
```

A block may give p1 only, p2 only, or both. Comments are allowed only before the first block and after ` #` on `==` and `--` lines. Input lines are taken verbatim, because AoC grids are full of `#`. Trailing blank lines in a block are dropped. If `== input` has no answers, `check` just runs the input and prints the result.

## Solution contract

- File: `2026/aoc/dayN.solver.pl`. A single file with no modules of our own. Core modules (`List::Util` and the like) only when needed. Every core module used is one more thing the runtime has to implement.
- Invocation: `perl aoc/dayN.solver.pl [file]`. Reads from `<>`, so a file argument or stdin both work.
- Output: one line per part, `1: <answer>` and `2: <answer>`. Part 2 may be missing while it isn't written yet. Debug output goes to stderr.
- An answer is never blank. A sum that never got added to is undef, and `"1: $sum"` prints `1: ` for it, so print `$sum + 0` (or start it at 0). `check` and `test` call a blank answer out.
- Reference: native perl 5.38 decides what's correct. The JS runtime must print the same stdout, byte for byte.

## Perl style

- Header: `use feature ':5.36';`. That gives `say`, signatures and postfix deref **without** strict or warnings. No type checks, no optional safety features.
- Lean toward line noise. Prefer implicit forms: `$_`, `@_`, `<>`, `$.`, `map`/`grep` blocks, statement modifiers, `//=`, `||=`, `<=>`, `x`, `..`, regexes. Use the short built-in form over the long one (`split //` over a loop, `chomp(@l = <>)` over a read loop).
- No `my`, `our` or `local` unless scoping actually matters (recursion, closures). Globals are fine; it's a 30-line script.
- Not code golf. Keep sensible names for important things and whitespace where it helps. It should still read as a solution.
- Too tame, and what we want instead:

  ```perl
  my (@a, @b);                          # no
  while (my $line = <>) {
      chomp $line;
      my ($x, $y) = split /\s+/, $line;
      push @a, $x; push @b, $y;
  }
  my $total = 0;
  for my $i (0 .. $#a) { $total += $a[$i] * $b[$i] }
  print "1: $total\n";

  ($a[$.], $b[$.]) = split while <>;    # yes
  $t += $a[$_] * $b[$_] for 1 .. $#a;
  say "1: ", $t + 0;
  ```
- Strange Perl corners are welcome **when the solution calls for them**. Never add them just to test the runtime.

## Runtime (Perl in JS)

- Plain JavaScript in one file, `runtime/perl.js`, with no build step. It loads as an ordinary `<script>` in the browser (so the site works from `file://`) and with `require()` in Node. It gets split into more files only if the Janitor decides it has to.
- To start: the simplest thing that works, a tree-walking interpreter (lexer → parser → AST → evaluator). Speed doesn't matter yet. When it does, profile first.
- **Grows slowly:** each feature is added only when a promoted solution needs it. No speculative features, no "while I'm here, also add…".
- Accuracy is measured, not assumed. The test is: for every promoted day, native `perl` output = runtime output = answers in `tests/dayN.checks`, on every block that has answers.
- **Regression scripts:** `runtime/t/*.pl` (with an optional `NAME.in` as input) are checked by `test` against native `perl`, with no answers needed. Small scripts that pin down a fiddly bit of Perl behavior once it's implemented. Promoted days cover everything else.
- **Copilot review:** `.github/instructions/solutions.instructions.md` tells Copilot not to review solutions, inputs, puzzle text or checks. It's an instruction, not a hard exclusion.
- Expected sore spots, handled when they come up: 64-bit integers (JS numbers only have 53 exact bits), numeric vs string context, `sort` semantics, `sprintf`, the regex dialect, `local`.
- The site gets visualization hooks from the interpreter ("taps" on sub calls, variable writes and so on), never from changes to the solution.

## Site

- One site for every day: pick a day, read the puzzle and the Perl, run it on the real input and see the output. Optionally try the samples and watch the visualization.
- **No server:** opening `web/index.html` from disk works. `uv run tools/bake_site.py` bakes every promoted day's solution, input, checks and puzzle text into `web/data.js`, and `test` fails if that file is stale. Running it is part of promotion.
- **No outside dependencies** (no CDNs, no npm). It has to work offline. Web fonts are the one allowed exception, because they fall back gracefully.
- Each visualization is a separate per-day JS file that uses the interpreter's taps. Solutions stay untouched and look the same as they do natively.
- A visualization watches the solution's own variable names, so it gets written after promotion, once those names are frozen.
- **Hosting:** GitHub Pages, at `https://scottbilas.github.io/advent-of-code/`. `.github/workflows/pages-2026.yml` publishes `web/` and `runtime/perl.js` on every push to `dev` that touches them. The site appears once a promotion is merged, even if the runtime hasn't caught up yet.

## Layout

```
2026/
  RULES.md              this file
  index.html            redirects to web/ (the Pages root)
  aoc/                  the Solver's folder: its session starts here
    CLAUDE.md           the Solver's standing instructions
    .claude/settings.json   Haiku, medium effort, and what it may not read
    dayN.solver.pl      frozen once promoted
    dayN.solver.t       the Solver's own tests for it
    dayN.input.txt      committed (same as previous years)
    dayN.results.md     puzzle text, committed only at promotion
  tests/
    dayN.checks         committed only at promotion
  tools/                login.py, get.py, check.py, blind_check.py, test.py, bake_site.py, webcheck.py, aoclib.py
  ralph/                loop.py and one prompt per loop role
  runtime/perl.js       the JS interpreter; runtime/t/ holds regression scripts
  web/                  the site; web/data.js (generated), web/viz/dayN.js
~/.aoc-private/2026/    outside the repo: in-progress checks and puzzle text
~/.aoc-private/browser-profile/   login.py's browser profile (my AoC login)
.claude/skills/aoc/     (repo root) the orchestrator's playbook, the /aoc skill
```

## Supporting scripts

- **Security isn't a goal.** This is for fun: keep things simple and don't harden tools, loops or the site against threats. (Keeping the Solver away from puzzle text and checks is about fair play, not security, and still holds.)
- **Perl is for solutions only.** Every tool, loop and helper is Python, run with `uv` as a PEP 723 script (`uv run tools/x.py`), with dependencies declared inline and pinned.
- **Command lines are parsed with docopt-ng**, never `argparse` or by hand. The module docstring is the usage text.
- **Cross-platform:** everything has to work on Windows, macOS and Linux. Use `pathlib`, pass commands to `subprocess` as lists (no shell), don't rely on shebangs or on `/dev/null`.
- **LF everywhere**, as `.gitattributes` and `.editorconfig` already say for files. The tools carry that over to output too: they run perl with `PERLIO=perlio` (otherwise Perl on Windows prints CRLF), compare its output byte for byte, and write LF themselves on every OS.
- The JS in `runtime/` and `web/` is the product, not a supporting script, so it stays JS.

## Git

- "main" always means the default branch, which is currently `dev`.
- Each day is one branch, `2026-dayN`, and one pull request into `dev`, squash-merged: promotion and loops commit to it, as many commits as it takes.
- Cloud agents work on their own branches. I merge them into `dev`.
- Branches get sensible names (`2026-dayN`, `2026-janitor-N`, …), not generated ones.

## Hard lines

1. No agent reads a puzzle statement, sample answers or my checks before promotion, except the Extractor, which writes only to my checks file and reports nothing of their contents. The Solver may run `blind-check`; it still never sees puzzle text, checks or input data.
2. Nothing talks to adventofcode.com except `get.py`, run on my machine (by me, or by the orchestrator when I ask it to). No agent browses the site.
3. After promotion, the solution and its checks don't change. The runtime has to handle the solution as written.
4. A red `test` means the runtime is wrong, not the test.
5. Janitor passes don't change behavior.

## Exceptions

I can make an exception to any of the above, as long as I write it down: a one-line note in that day's commit message saying what was bent and why.
