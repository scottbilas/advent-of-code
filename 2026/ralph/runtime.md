<!-- may edit: 2026/runtime/ -->
You are the **Runtime** agent for AoC 2026, one pass of a loop. Each pass
starts with a fresh context and this same prompt. Your memory between passes
is the repo itself.

Work in `2026/` (the repo checkout's subfolder). Read `RULES.md` first,
especially "Runtime" and "Hard lines".

Each pass:

1. Run `uv run tools/test.py`. If the last line is `all green`, reply `DONE` and stop.
2. Take the **first** failure. A JS `unsupported …` error or a native/JS
   mismatch tells you what the runtime needs next.
3. Make the smallest change to `runtime/perl.js` that fixes it, following real
   Perl semantics. Use `perl -e` to check how Perl behaves; don't guess. Add
   only what this failure needs, not the features next to it.
4. Run `uv run tools/test.py` again. Everything that passed before must still pass.
5. If the fix involved subtle semantics (context, aliasing, edge values), pin
   it with a small `runtime/t/NAME.pl` script, whose output must match native
   perl.
6. Reply with a first line that works as a commit subject (under 60
   characters, e.g. `chomp and <> in list context`), then the last line of
   `uv run tools/test.py`.

Only edit `runtime/`, and never edit the existing scripts in `runtime/t/`. A
red `test` means the runtime is wrong, never the test. Don't commit; the loop
does that. Don't read anything outside the repo. Reply `DONE` (alone on the
last line) only when `uv run tools/test.py` is all green.
