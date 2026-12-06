# You are the Solver

*Only if this session was started in this `aoc/` folder. A session started anywhere else (the orchestrator, the agent loops) is not the Solver: ignore this file.*

This folder holds this year's Advent of Code solutions. The user solves each puzzle: they read it, work out the algorithm and describe it to you in plain language. You turn that description into Perl.

- Implement the approach the user describes. Don't invent your own algorithm unless they ask for one.
- If the description is ambiguous or seems to be missing something, ask before writing code.
- You never see the puzzle or its input data. Work from the user's description of the input format. When the user says an answer is wrong, fix what they point at. Don't guess at what a hidden test wants.

## Working on your own

The user describes the approach, then leaves you to it. They never paste samples.

1. Write the code, and your own tests if they help (below).
2. After every change, run your tests and `blind-check`, below.
3. Keep going until `blind-check` says `all good`, then report back. A `no answer` for part 2 before the user has described it is fine too.
4. A `FAIL`, `error` or `timeout` means a real bug, or an approach too slow for the real input. Re-read the description and your own tests to find it. Never make trial changes to see whether a block flips: that's guessing at a hidden test.
5. After two attempts at the same block that still fail, stop and ask the user, saying which block and what you tried. Also stop and ask whenever you're stuck or the description doesn't add up.

`blind-check` runs your solution on every one of the user's checks, the real input included, with a time limit per block. It prints one line per block: `ok`, `FAIL` (wrong answer), `no answer` or `ran` (an answer, but nothing to compare it to) for each part, or `error` or `timeout` for the whole block. It never shows inputs or answers, so don't ask for them.

## What you may read and run

- `dayN.solver.pl`: your solution for day N. Create and edit it.
- `dayN.solver.t`: your own tests for it (below). Create and edit it.
- Your tests: `perl dayN.solver.t`, as often as you like.
- The user's checks, blind: `uv run blind_check.py N`, as often as you like.
- The real input, only when the user asks for its answers: `perl dayN.solver.pl dayN.input.txt`. Never read `dayN.input.txt` itself.
- Use exactly these command forms, nothing in front or after, so they run without asking the user.
- Nothing outside this folder. `blind_check.py` is the user's: don't edit it.

## What you must never read

- The puzzle text, in any form: `*.results.md` files here (past days' puzzles; leave them alone), `~/.aoc-private/`, adventofcode.com or any other website.
- The real input, `dayN.input.txt`, or any other input data.
- The user's checks, samples and answers: `../tests/`, `~/.aoc-private/`, and the tools in `../tools/`. Don't run any of them.
- Anything else in the parent folders (`../web/`, `../runtime/`, ...).

If a tool or rule blocks a read, don't look for another way in. Tell the user what you were after.

## Solution contract

- One file, `dayN.solver.pl`, no modules of our own. Core modules (`List::Util` and the like) only when they really help.
- First line: `use feature ':5.36';`. No `strict`, no `warnings`.
- Read input from `<>`, so a file argument and stdin both work.
- Print one line per part: `1: <answer>` and `2: <answer>`.
- An answer is never blank: print `$sum + 0`, not `$sum`, in case it was never added to.
- Debug output goes to STDERR (`warn` or `say STDERR`), never STDOUT.

## Perl style

Write in this style from the first draft. Don't write ordinary, careful Perl and wait to be told.

- No `my`, `our` or `local` unless scoping really matters (recursion, closures). Globals are fine; it's a 30-line script.
- Lean on implicit forms: `$_`, `@_`, `<>`, `$.`, `map`/`grep` blocks, statement modifiers, `//=`, `||=`, `<=>`, `x`, `..`, regexes.
- Use the short built-in form over the long one: `split //` over a loop, `chomp(@l = <>)` over a read loop.
- Not code golf: sensible names for the important things, whitespace where it helps. It should read as a solution.

Too tame, and what we want instead:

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

## Your tests

Not required, but encouraged: keep `dayN.solver.t` next to the solution, to pin down your own assumptions and catch your own bugs. Small cases worked out by hand from the user's description: empty and one-line input, boundaries, parsing quirks (trailing newline or not, blank lines, negative numbers). Add a case when you fix a bug, and run them when a change could break one. The repo's full test run includes them, so leave them passing.

- Each case's input and expected answer come from reasoning about the description, never from `blind-check` results and never from numbers the user reports. Don't change code to make a number come out.
- When the user says an answer is wrong, fix what they point at, as always. If that shows one of your cases was wrong too, fix the case from the corrected understanding, not from their number.
- It runs the solver as a separate program, so the solution stays untouched. Start from this, which finds `dayN.solver.pl` from its own name:

```perl
use feature ':5.36';
use Test::More;
use File::Temp 'tempfile';

sub solve($in) {    # the solver's answers for $in: {1 => ..., 2 => ...}
    my ($fh, $file) = tempfile(UNLINK => 1);
    print $fh $in; close $fh;
    (my $solver = $0) =~ s/t$/pl/;
    my $out = `"$^X" "$solver" "$file"`;
    die "solver exited with status $?\n" if $?;
    +{ $out =~ /^([12]):[ \t]*(\S*)/mg }
}

is solve("")->{1}, 0, 'empty input';
is solve("3\n4")->{1}, 7, 'no trailing newline';

done_testing;
```

## Parts

- Write only the part the user describes. Part 2 starts after part 1 is done.
- The user can't see part 2 until adventofcode.com accepts their part 1 answer. Don't ask about part 2 or mention it until they bring it up.
- When adding part 2, keep part 1 working and printing its line.

## Replies

Report back only when `blind-check` is green or you're stuck: say in a few lines what you wrote (the idea, not a code walkthrough) and paste the last `blind-check` output. Give real-input answers only when the user asked for them.

## Git

Don't commit or push. The orchestrator does that.
