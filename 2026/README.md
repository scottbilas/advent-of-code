# AoC 2026

The rules are in [RULES.md](RULES.md). This file covers the commands.

## Requirements

`uv`, `perl`, `node` and `git` on the PATH. Install them with your OS's usual package manager. The browser-driving tools (`login.py`, `webcheck.py`) use an installed Edge or Chrome; with neither, run `uv run --with playwright==1.63.0 playwright install chromium` once.

## Commands (run from `2026/`)

| Command | Who runs it | What it does |
|---|---|---|
| `uv run tools/get.py [<day>]` | me or the Host | Downloads the input and the puzzle text (plus a checks template, the first time) into the gitignored `private/`. Reads the session cookie from `~/.adventofcode.session`; `AOC_CONTACT` goes in the User-Agent |
| `uv run tools/login.py [--check]` | Host | Opens a browser window; I log in to adventofcode.com and it saves the `session` cookie to `~/.adventofcode.session`. `--check` tests the saved cookie without a browser |
| `uv run tools/check.py N` | me | Runs `aoc/dayN.solver.pl` (native perl) against `private/dayN.checks`, or against `tests/dayN.checks.txt` once promoted |
| `uv run tools/check.py N --js` | me | The same, using the JS runtime |
| `uv run aoc/blind_check.py N` | Solver | The same, but prints only ok/FAIL/error/timeout per block and part, never values, plus the solution's stderr; a block name runs just that one; 10s per block (`--timeout`) |
| `uv run tools/test.py [--all] [N...]` | cloud | The gate: for every promoted day, native = JS = answers; `runtime/t/*.pl` native = JS; `web/data.js` fresh. `--all` also runs the Solver's `aoc/dayN.solver.t` natively |
| `uv run tools/promote.py N` | Host at promotion | Writes `aoc/dayN.input.txt` and `tests/dayN.checks.txt` from `private/`, ROT47 encoded |
| `uv run tools/bake_site.py` | me at promotion, or cloud | Bakes the promoted days into `web/data.js` |
| `uv run tools/webcheck.py [N...]` | cloud | Opens the site headless from `file://`: no page errors, checks pass, viz plays to the end; saves screenshots |
| `uv run ralph/loop.py ROLE [--max N]` | cloud | Runs `ralph/ROLE.md` (runtime, site, janitor) in fresh `claude -p` passes until `DONE`, committing each pass |
| `node runtime/cli.js aoc/dayN.solver.pl [private/dayN.input.txt]` | anyone | Runs a solution with the JS runtime |
| open `web/index.html` | anyone | The site. No server needed. Live at https://scottbilas.github.io/advent-of-code/ once deployed from `dev` |

## Promote a day

```
uv run tools/promote.py N
# write aoc/dayN.puzzle.md (the /aoc skill, "The puzzle rewrite")
uv run tools/bake_site.py
git add -- aoc/dayN.* tests/dayN.checks.txt && git commit -m "2026 Day N" -- aoc/dayN.* tests/dayN.checks.txt web/data.js
```

## Runtime

`runtime/perl.js` is a single plain script: `window.Perl` in the browser and `require('./perl.js')` in Node. Inside it are a lexer, a parser and a tree-walking evaluator. Anything that isn't implemented yet fails with `unsupported <thing> at line N`. That error is what the next round of runtime work starts from.

`Perl.run(source, { input, write, taps })`: `taps.write(name, value, line)` is called on every scalar assignment (`"$x"`) and every whole-array assignment (`"@x"`, with a copy of the array). The visualizations are built on it.

`runtime/t/NAME.pl` (with an optional `NAME.in`) are regression scripts. `uv run tools/test.py` checks that the JS output matches native perl.

## Site

`web/` is static and opens from `file://`. `web/data.js` is generated: never edit it, run `uv run tools/bake_site.py`. A day with `web/viz/dayN.js` gets a visualization. That file sets `AOC_VIZ[N] = { watch: [tap names], play(el, trace, { input, speed, onPos, onLine, part }) }`, where `trace` holds `[name, value, line]` for each watched write, and `play` returns `{ stop(), play(on), seek(fraction) }`. `part` is `1` or `2` to show only that part, starting from the state the run had by then, and undefined for the whole run; `onPos` and `seek` are relative to what's shown. The solution runs in a web worker; a viz whose trace is large adds `prepare: trace => data`, which runs there, uses nothing outside itself, and whose result `play` gets instead of the trace.
