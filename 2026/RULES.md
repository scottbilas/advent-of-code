# AoC 2026: The Rules

The plan for this year, written before day 1. These rules are fixed for the
year. If one turns out to be wrong, change it here in its own commit and say
why. Don't just drift away from it.

## The idea

- **I solve every puzzle.** AI writes all the code.
- AI never sees a puzzle statement, sample answers or my checks until I've
  solved both parts.
- Solutions are written in **Perl**.
- The **web harness** runs every solved day in the browser, using a **Perl
  interpreter written in JavaScript**. The AI builds that interpreter one
  feature at a time, adding only what solved days need. No WebPerl and no
  existing Perl-to-JS projects.
- It's meant to be fun.

## Two places, four roles

| Role | Where | Does | Never |
|---|---|---|---|
| **Me** | local | Reads the puzzle, works out the algorithm, writes and runs the checks, decides when a day is solved | Hand-writes code (barring emergencies; see Exceptions) |
| **Solver** | local Claude Code session | Turns what I describe into Perl. Runs the solver on the real input or on data I paste | Reads puzzle text or checks; visits adventofcode.com; tunes code to pass tests it can't see |
| **Runtime** | cloud, Ralph loop | Extends the JS interpreter until every promoted day matches native Perl | Edits solutions, checks or answers |
| **Site** | cloud | Builds the web harness and per-day visualizations | Edits solutions, checks or answers |
| **Janitor** | cloud, every few days (after days 4, 8, 12) | Simplifies and shrinks the runtime and site; removes drift and dead code | Changes behavior: all tests must stay green |

Default model: Haiku at medium effort. I can change this per role.

The local side is for solving: live Perl, quick iteration. The cloud side is
for the fun part: interpreter and website. The two meet in a single **promote**
commit (below).

## Daily flow

1. **Get.** I run `uv run tools/get.py N`. It downloads `aoc/dayN.input.txt`
   into the repo and the puzzle text into my private folder as
   `~/.aoc-private/2026/dayN.md`, never into the repo. The first time, it also
   starts `dayN.checks` there from the puzzle's first example. It reads my
   session cookie from `~/.adventofcode.session`, and `AOC_CONTACT` (if set)
   goes in its User-Agent. I run it again after part 1 for part 2's text.
2. **Solve** (local). I describe the approach and the Solver writes
   `aoc/dayN.solver.pl`. I run `check N` myself and either pass the failures
   on or keep them to myself. We repeat until both parts are correct.
3. **Promote.** I copy my checks file into `tests/dayN.checks`, copy
   `~/.aoc-private/2026/dayN.md` to `aoc/dayN.results.md` and run `uv run tools/bake_site.py`. One commit:
   "2026 Day N". Until the runtime catches up, the site shows that day's
   `unsupported …` error, which is fine.
   From then on the solution is **frozen**.
4. **Runtime** (cloud). The Ralph loop runs `test` and keeps fixing the
   interpreter until day N, and every earlier day, pass.
5. **Site** (cloud). Day N shows up on the website, then gets a visualization.
6. **Janitor** (cloud, occasionally). Cleans up.

Days 4 to 6 can lag behind. Solving never waits for the cloud side.

## Keeping the tests away from the Solver

My checks change as I work toward an answer, and I don't want the agent quietly
changing code to keep them passing. So:

- Checks for unsolved days live **outside the repo**, in
  `~/.aoc-private/2026/dayN.checks`. Puzzle text goes in the same folder.
- `check N` is **my** command. The Solver doesn't run it. What the Solver
  learns about a failure is whatever I choose to tell it: a sample, a wrong
  number, or just "wrong".
- The Solver may run its own solution on the real input (the input gives
  nothing away) and on any data I paste into the chat.
- Enforcement: deny rules in the local Claude Code settings plus a sandbox
  read-deny on `~/.aoc-private`. **Setup test:** ask the Solver to read that
  folder and make sure it can't.
- Later idea, off by default: a `blind-check N` the Solver may run, which
  prints only `p1 ok / p2 FAIL` and no data. I'd enable it per day if I ever
  want it.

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

A block may give p1 only, p2 only, or both. Comments are allowed only before
the first block and after ` #` on `==` and `--` lines. Input lines are taken
verbatim, because AoC grids are full of `#`. Trailing blank lines in a block
are dropped. If `== input` has no answers, `check` just runs the input and
prints the result.

## Solution contract

- File: `2026/aoc/dayN.solver.pl`. A single file with no modules of our own.
  Core modules (`List::Util` and the like) only when needed. Every core
  module used is one more thing the runtime has to implement.
- Invocation: `perl aoc/dayN.solver.pl [file]`. Reads from `<>`, so a file
  argument or stdin both work.
- Output: one line per part, `1: <answer>` and `2: <answer>`. Part 2 may be
  missing while it isn't written yet. Debug output goes to stderr.
- An answer is never blank. A sum that never got added to is undef, and
  `"1: $sum"` prints `1: ` for it, so print `$sum + 0` (or start it at 0).
  `check` and `test` call a blank answer out.
- Reference: native perl 5.38 decides what's correct. The JS runtime must
  print the same stdout, byte for byte.

## Perl style

- Header: `use feature ':5.36';`. That gives `say`, signatures and postfix
  deref **without** strict or warnings. No type checks, no optional safety
  features.
- Lean toward line noise. Prefer implicit forms: `$_`, `@_`, `<>`, `$.`,
  `map`/`grep` blocks, statement modifiers, `//=`, `||=`, `<=>`, `x`, `..`,
  regexes. Use the short built-in form over the long one (`split //` over a
  loop, `chomp(@l = <>)` over a read loop).
- No `my`, `our` or `local` unless scoping actually matters (recursion,
  closures). Globals are fine; it's a 30-line script.
- Not code golf. Keep sensible names for important things and whitespace
  where it helps. It should still read as a solution.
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
- Strange Perl corners are welcome **when the solution calls for them**.
  Never add them just to test the runtime.

## Runtime (Perl in JS)

- Plain JavaScript in one file, `runtime/perl.js`, with no build step. It
  loads as an ordinary `<script>` in the browser (so the site works from
  `file://`) and with `require()` in Node. It gets split into more files only
  if the Janitor decides it has to.
- To start: the simplest thing that works, a tree-walking interpreter
  (lexer → parser → AST → evaluator). Speed doesn't matter yet. When it
  does, profile first.
- **Grows slowly:** each feature is added only when a promoted solution needs
  it. No speculative features, no "while I'm here, also add…".
- Accuracy is measured, not assumed. The test is: for every promoted day,
  native `perl` output = runtime output = answers in `tests/dayN.checks`, on
  every block that has answers.
- **Regression scripts:** `runtime/t/*.pl` (with an optional `NAME.in` as
  input) are checked by `test` against native `perl`, with no answers needed.
  When a day stops being a test (a rehearsal day, say), its solution moves there
  as `retired-YYYY-dayN.pl`, so the features it used stay covered. Add one
  whenever a fix needs pinning down.
- **Copilot review:** `.github/instructions/solutions.instructions.md` tells
  Copilot not to review solutions, inputs, puzzle text, checks or retired
  solutions. It's an instruction, not a hard exclusion.
- Expected sore spots, handled when they come up: 64-bit integers (JS numbers
  only have 53 exact bits), numeric vs string context, `sort` semantics,
  `sprintf`, the regex dialect, `local`.
- The site gets visualization hooks from the interpreter ("taps" on sub calls,
  variable writes and so on), never from changes to the solution.

## Site

- One site for every day: pick a day, read the puzzle and the Perl, run it on
  the real input and see the output. Optionally try the samples and watch the
  visualization.
- **No server:** opening `web/index.html` from disk works. `uv run tools/bake_site.py` bakes
  every promoted day's solution, input, checks and puzzle text into
  `web/data.js`, and `test` fails if that file is stale. Running it is part of
  promotion.
- **No outside dependencies** (no CDNs, no npm). It has to work offline. Web
  fonts are the one allowed exception, because they fall back gracefully.
- Each visualization is a separate per-day JS file that uses the interpreter's
  taps. Solutions stay untouched and look the same as they do natively.
- A visualization watches the solution's own variable names, so it gets
  written after promotion, once those names are frozen.
- **Hosting:** GitHub Pages, at `https://scottbilas.github.io/advent-of-code/`.
  `.github/workflows/pages-2026.yml` publishes `web/` and `runtime/perl.js` on
  every push to `dev` that touches them. The site appears once a promotion is
  merged, even if the runtime hasn't caught up yet.

## Layout

```
2026/
  RULES.md              this file
  index.html            redirects to web/ (the Pages root)
  aoc/
    dayN.solver.pl      frozen once promoted
    dayN.input.txt      committed (same as previous years)
    dayN.results.md     puzzle text, committed only at promotion
  tests/
    dayN.checks         committed only at promotion
  tools/                get.py, check.py, test.py, bake_site.py, webcheck.py, aoclib.py
  ralph/                loop.py and one prompt per cloud role
  runtime/perl.js       the JS interpreter; runtime/t/ holds regression scripts
  web/                  the site; web/data.js (generated), web/viz/dayN.js
~/.aoc-private/2026/    outside the repo: in-progress checks and puzzle text
```

## Supporting scripts

- **Perl is for solutions only.** Every tool, loop and helper is Python, run
  with `uv` as a PEP 723 script (`uv run tools/x.py`), with dependencies
  declared inline and pinned.
- **Command lines are parsed with docopt-ng**, never `argparse` or by hand.
  The module docstring is the usage text.
- **Cross-platform:** everything has to work on Windows, macOS and Linux. Use
  `pathlib`, pass commands to `subprocess` as lists (no shell), don't rely on
  shebangs or on `/dev/null`.
- **LF everywhere**, as `.gitattributes` and `.editorconfig` already say for
  files. The tools carry that over to output too: they run perl with
  `PERLIO=perlio` (otherwise Perl on Windows prints CRLF), compare its output
  byte for byte, and write LF themselves on every OS.
- The JS in `runtime/` and `web/` is the product, not a supporting script, so
  it stays JS.

## Git

- "main" always means the default branch, which is currently `dev`.
- Promote commits land on `dev`.
- Cloud agents work on their own branches. I merge them into `dev`.
- Branches get sensible names (`2026`, `runtime-dayN`, …), not generated ones.

## Hard lines

1. No agent reads a puzzle statement, sample answers or my checks before
   promotion.
2. Nothing talks to adventofcode.com except `get.py`, run on my machine (by me,
   or by the orchestrator when I ask it to). No agent browses the site.
3. After promotion, the solution and its checks don't change. The runtime has
   to handle the solution as written.
4. A red `test` means the runtime is wrong, not the test.
5. Janitor passes don't change behavior.

## Exceptions

I can make an exception to any of the above, as long as I write it down: a
one-line note in that day's commit message saying what was bent and why.
