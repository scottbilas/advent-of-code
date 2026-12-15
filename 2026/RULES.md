# AoC 2026: The Rules

The plan for this year, written before day 1. These rules are fixed for the year. To change one, edit it here and say why, in the same commit as whatever follows from it: a commit is one change, however many files it touches. Don't just drift away from it.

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
| **Host** | Claude Code session in the main checkout on `dev`, following the `/aoc` skill (`.claude/skills/aoc/`) | Runs everything around the puzzle: login, `get`, `check`, promotion, the agent loops | Writes solution code; passes anything to the Solver |
| **Solver** | Claude Code session in `2026/aoc/` (Haiku, low effort), briefed by `aoc/CLAUDE.md` and fenced in by `aoc/.claude/settings.json` | Turns what I describe into Perl. Runs its own tests and `blind-check` after every change until they're green, then reports; reports the real input's answers when a part goes green; when I say the day is solved, commits its two files once, then polishes them | Reads puzzle text, checks or input data; visits adventofcode.com; tunes code to pass tests it can't see |
| **Extractor** | One-shot subagent of the Host (Sonnet, medium effort), run by `start` and `part2` | Copies the puzzle's examples and the answers it states into my checks file, then reports "done" and the block names | Reports inputs or answers; touches answers I filled in; talks to the Solver |
| **Runtime** | Ralph loop (`ralph/loop.py runtime`), run by the Host in a worktree | Extends the JS interpreter until every promoted day matches native Perl | Edits solutions, checks or answers |
| **Site** | Ralph loop (`site`) | Builds the web harness and per-day visualizations | Edits solutions, checks or answers |
| **Janitor** | Ralph loop (`janitor`), every few days (after days 4, 8, 12) | Simplifies and shrinks the runtime and site; removes drift and dead code | Changes behavior: all tests must stay green |

Default model for the agents: Sonnet at medium effort. The Solver is Haiku at low. I can change this per role.

Solving and the fun part (interpreter, website) meet in a single **promote** commit (below).

## Daily flow

I talk to the Host in plain words or `/aoc` commands; it runs the tools. Everything happens on `dev` in the main checkout, as in the repo's `AGENTS.md`.

1. **Start** (`/aoc start N`). It renames itself "2026 Day N Host", checks my adventofcode.com login (`tools/login.py`, which opens a browser window for me if the cookie has expired), then runs `get.py N`: `dayN.input.txt`, the puzzle text (`dayN.md`) and, the first time, a starter `dayN.checks`, all into the gitignored `private/`. It shows me the puzzle, then the Extractor adds the puzzle's examples to my checks, and it starts the Solver session ("2026 Day N Solver") in `aoc/`.
2. **Solve.** I describe the approach in the Solver session, and it writes `aoc/dayN.solver.pl`, checking itself with `blind-check` until it's green or stuck. `/aoc check N` shows me my checks with their values; I pass on to the Solver whatever I choose. `/aoc part2 N` fetches part 2 once part 1 is in, and the Extractor adds part 2's examples and answers.
3. **Polish.** Once both parts are solved I tell the Solver. It commits its two files as they are (`2026 Day N: solver as solved`, so the history keeps the original), then optimizes, Perl-ifies and cleans up, with `blind-check` as its regression gate, and reports. The Solver owns those two files until it reports and the Host stays out of them, so nothing collides and nobody waits.
4. **Promote** (`/aoc promote N`, only when I say, after the polish). My checks and the input are written ROT47 encoded to `tests/dayN.checks.txt` and `aoc/dayN.input.txt` (`promote.py`), a rewrite of the puzzle goes in `aoc/dayN.puzzle.md` (see Publishing), the site data is rebaked, `update_results.py` redraws the results grid, and it's one commit on `dev` ("2026 Day N"). I never review the rewrite before it's committed; I spot-check it afterwards. If I change a promoted solution later, rebake, commit and run the loops again.
5. **Loops** (`/aoc loops`). In a worktree the repo's Orchestrator makes (`2026-loops-dayN`): the Runtime loop fixes the interpreter until day N and every earlier day pass, then the Site loop adds the day's visualization. The Orchestrator squash-lands it on `dev`. The Host's last task is a full test run on `dev`, fresh timings and a redrawn README grid, committed. It deploys when I push. If I push before the runtime catches up, the site shows that day's `unsupported …` error, which is fine.
6. **Janitor** (`/aoc janitor`, occasionally). Cleans up in a worktree of its own, landed the same way.

Days can lag behind on the site. Solving never waits for the loops.

## Keeping the tests away from the Solver

My checks change as I work toward an answer, and I don't want the agent quietly changing code to keep them passing. So:

- Checks for unsolved days live in the gitignored `private/dayN.checks`, never committed. Puzzle text and input go in the same folder.
- `check N` is **my** command (the Host runs it for me). The Solver doesn't run it.
- `blind-check N` (`aoc/blind_check.py`) is the Solver's. It runs every block of my checks, the real input included, or just the one it's given by name, and prints `ok`, `FAIL`, `no answer`, `error` or `timeout` per block and part, never inputs or expected or sample answers. It also prints the solution's stderr under each block, because debugging blind was too hard; a solution that dumps what it parsed therefore shows that input, so the Solver uses stderr only when I tell it to. With `--answers` it also prints what the solution answers for the real input. A time limit per block (10s by default) stops a brute force that would stall on the real input. The Solver runs it after every change and reports to me when it's green or stuck. A failing block means re-reading my description for a real bug, never trial changes to make it flip; after two failed attempts at one block it asks me. Beyond that, what it learns about a failure is whatever I choose to tell it.
- The Solver never reads input data files, the real input or samples, and works only from my description of the format (and its own debug output, above). It gets the real input's answers from `blind-check --answers`, for me to type in when a part goes green or when I ask.
- The Solver may keep its own tests in `aoc/dayN.solver.t`: small cases it works out from my description to check its assumptions and find its own bugs, never from numbers I report. They're committed with the solution. Only the repo-wide run, `test --all`, runs them (natively, untimed). The Host, `check`, the loops and the site care only about the solution.
- Enforcement: the Solver's session starts in `aoc/`, and `aoc/.claude/settings.json` denies it reads of `private/`, `tests/`, the tools, the input and the puzzle text, and allows exactly one tool command, `blind-check`. **Setup test:** on the first real day, ask the Solver to read those and make sure it can't.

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

== input             # the special name "input" means the real input
-- p1 681
-- p2 348820208020395
```

A block may give p1 only, p2 only, or both. Comments are allowed only before the first block and after ` #` on `==` and `--` lines. Input lines are taken verbatim, because AoC grids are full of `#`. Trailing blank lines in a block are dropped. If `== input` has no answers, `check` just runs the input and prints the result.

## Publishing

Advent of Code asks people not to republish its puzzle text or inputs, and the repo and site are public. So:

- The original text, the input and the plain checks stay in `private/`.
- Committed inputs and checks (which hold the puzzle's examples) are ROT47 encoded. It's light obfuscation, not secrecy, and it compresses like the original.
- The committed puzzle is a rewrite: the original's rules in our own words, nothing missing and nothing added (no hints, inferences or clarifications), with no story or examples, in the shape the `/aoc` skill sets. The title and the names of things stay, and the site links to the original, crediting Eric Wastl.

## Solution contract

- File: `2026/aoc/dayN.solver.pl`. A single file with no modules of our own. Core modules (`List::Util` and the like) are fine where they save writing something ourselves, without overusing them: each one is one more thing the runtime has to implement.
- Invocation: `perl aoc/dayN.solver.pl [file]`. Reads from `<>`, so a file argument or stdin both work.
- Output: one line per part, `1: <answer>` and `2: <answer>`. Part 2 may be missing while it isn't written yet. Debug output goes to stderr.
- Inputs are perfect: solutions have no guards, validation or fallbacks for empty, missing or malformed data (no `$sum + 0` in case nothing was added). `check` and `test` call a blank answer out.
- Reference: native perl 5.38 decides what's correct. The JS runtime must print the same stdout, byte for byte.

## Perl style

- Header: `use feature ':5.36';`. That gives `say`, signatures and postfix deref **without** strict or warnings. No type checks, no optional safety features.
- Lean toward line noise. Prefer implicit forms: `$_`, `@_`, `<>`, `$.`, `map`/`grep` blocks, statement modifiers, `//=`, `||=`, `<=>`, `x`, `..`, regexes. Use the short built-in form over the long one (`split //` over a loop, `chomp(@l = <>)` over a read loop).
- Globals are fine. Prefer code that would be easy to make parallel later (independent pieces of work don't share state), but the Solver's first version is still as simple as possible: nothing is built for parallelism.
- Readability isn't a goal. Don't make code hard to read on purpose, but never pass up a Perl idiom because it's harder to read.
- Too tame, and what we want instead:

  ```perl
  while ($line = <>) {                  # no
      chomp $line;
      ($x, $y) = split /\s+/, $line;
      push @a, $x; push @b, $y;
  }
  $total = 0;
  for $i (0 .. $#a) { $total += $a[$i] * $b[$i] }
  print "1: $total\n";

  ($a[$.], $b[$.]) = split while <>;    # yes
  $t += $a[$_] * $b[$_] for 1 .. $#a;
  say "1: $t";
  ```
- Strange Perl corners are welcome **when the solution calls for them**. Never add them just to test the runtime.

## Runtime (Perl in JS)

- Plain JavaScript in one file, `runtime/perl.js`, with no build step. It loads as an ordinary `<script>` in the browser (so the site works from `file://`) and with `require()` in Node. It gets split into more files only if the Janitor decides it has to.
- To start: the simplest thing that works, a tree-walking interpreter (lexer → parser → AST → evaluator). Speed doesn't matter yet. When it does, profile first.
- **Grows slowly:** each feature is added only when a promoted solution needs it. No speculative features, no "while I'm here, also add…".
- Accuracy is measured, not assumed. The test is: for every promoted day, native `perl` output = runtime output = answers in `tests/dayN.checks`, on every block that has answers.
- **Regression scripts:** `runtime/t/*.pl` (with an optional `NAME.in` as input) are checked by `test` against native `perl`, with no answers needed. Small scripts that pin down a fiddly bit of Perl behavior once it's implemented. Promoted days cover everything else.
- Expected sore spots, handled when they come up: 64-bit integers (JS numbers only have 53 exact bits), numeric vs string context, `sort` semantics, `sprintf`, the regex dialect, `local`.
- The site gets visualization hooks from the interpreter ("taps" on sub calls, variable writes and so on), never from changes to the solution.

## Site

- One site for every day: pick a day, read the puzzle and the Perl, run it on the real input and see the output. Optionally try the samples and watch the visualization.
- **No server:** opening `web/index.html` from disk works. `uv run tools/bake_site.py` bakes every promoted day's solution, input, checks and rewritten puzzle into `web/data.js` (input and checks still encoded), and `test` fails if that file is stale. Running it is part of promotion.
- **No outside dependencies** (no CDNs, no npm). It has to work offline. Two exceptions: web fonts, because they fall back gracefully, and three.js for 3D visualizations, as a copy committed under `web/vendor/` and left as downloaded.
- Each visualization is a separate per-day JS file that uses the interpreter's taps. Solutions stay untouched and look the same as they do natively.
- A change to how the site behaves in general applies to every day, so it goes in the shared code, not in one day's visualization.
- A visualization watches the solution's own variable names, so it gets written after promotion, and revisited if I optimize the solution.
- **Hosting:** GitHub Pages, at `https://scottbilas.github.io/advent-of-code/`. `.github/workflows/pages-2026.yml` publishes `web/` and `runtime/perl.js` on every push to `dev` that touches them. The site appears once a promotion is pushed, even if the runtime hasn't caught up yet.

## Layout

```
2026/
  RULES.md              this file
  index.html            redirects to web/ (the Pages root)
  aoc/                  the Solver's folder: its session starts here
    CLAUDE.md           the Solver's standing instructions
    .claude/settings.json   Haiku, low effort, and what it may not read
    dayN.solver.pl      the solution: committed as solved, then polished, then promoted
    dayN.solver.t       the Solver's own tests for it
    dayN.input.txt      the input, encoded, committed only at promotion
    dayN.puzzle.md      the puzzle rewritten, committed only at promotion
    blind_check.py      the Solver's blind-check; here, not in tools/, because Claude Code checks a `uv run` script's path against the Solver's tools/ deny
  tests/
    dayN.checks.txt     encoded, committed only at promotion
  tools/                login.py, get.py, check.py, test.py, bake_site.py, webcheck.py, promote.py, aoclib.py
  ralph/                loop.py and one prompt per loop role
  runtime/perl.js       the JS interpreter; runtime/t/ holds regression scripts
  web/                  the site; web/data.js (generated), web/viz/dayN.js
  private/              gitignored: puzzle text, inputs and checks, in plain text
~/.aoc-private/browser-profile/   login.py's browser profile (my AoC login)
.claude/skills/aoc/     (repo root) the Host's playbook, the /aoc skill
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
- As the repo's `AGENTS.md` says: everything is local on `dev` (promotion is one commit there), worktrees only for the loops or when I ask, made and squash-landed by the Orchestrator, and I say when to push.
- Branches get sensible names (`2026-loops-dayN`, `2026-janitor-N`, …), not generated ones.

## Hard lines

1. No agent reads a puzzle statement, sample answers or my checks before promotion, except the Extractor, which writes only to my checks file and reports nothing of their contents. The Solver may run `blind-check`; it still never sees puzzle text or checks, and sees input data only as far as its solution's debug output shows it.
2. Nothing talks to adventofcode.com except `get.py`, run on my machine (by me, or by the Host when I ask it to). No agent browses the site.
3. After promotion, the checks don't change, and only I decide to change a solution; the loops never do. The runtime has to handle the solution as written.
4. A red `test` means the runtime is wrong, not the test.
5. Janitor passes don't change behavior.

## Exceptions

I can make an exception to any of the above, as long as I write it down: a one-line note in that day's commit message saying what was bent and why.
