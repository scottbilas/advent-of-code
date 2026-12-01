# AoC 2026

The rules are in [RULES.md](RULES.md). This file covers the commands.

## Commands (run from `2026/`)

| Command | Who runs it | What it does |
|---|---|---|
| `tools/check N` | me | Runs `aoc/dayN.solver.pl` (native perl) against `~/.aoc-private/2026/dayN.checks`, or against `tests/dayN.checks` once promoted |
| `tools/check N --js` | me | The same, using the JS runtime |
| `tools/test [N...]` | cloud | The gate: for every promoted day, native = JS = answers; `runtime/t/*.pl` native = JS; `web/data.js` fresh |
| `tools/site` | me at promotion, or cloud | Bakes the promoted days into `web/data.js` |
| `node runtime/cli.js aoc/dayN.solver.pl [input]` | anyone | Runs a solution with the JS runtime |
| open `web/index.html` | anyone | The site. No server needed. Live at https://scottbilas.github.io/advent-of-code/ once deployed from `dev` |

## Promote a day

```
cp ~/.aoc-private/2026/dayN.checks tests/
# also add aoc/dayN.results.md (the puzzle text)
tools/site
git add aoc/dayN.* tests/dayN.checks web/data.js && git commit -m "2026 Day N"
```

## Runtime

`runtime/perl.js` is a single plain script: `window.Perl` in the browser and
`require('./perl.js')` in Node. Inside it are a lexer, a parser and a
tree-walking evaluator. Anything that isn't implemented yet fails with
`unsupported <thing> at line N`. That error is what the next round of runtime
work starts from.

`Perl.run(source, { input, write, taps })`: `taps.write(name, value, line)` is
called on every scalar assignment (`"$x"`) and every whole-array assignment
(`"@x"`, with a copy of the array). The visualizations are built on it.

`runtime/t/NAME.pl` (with an optional `NAME.in`) are regression scripts.
`tools/test` checks that the JS output matches native perl.

## Site

`web/` is static and opens from `file://`. `web/data.js` is generated: never edit
it, run `tools/site`. A day with `web/viz/dayN.js` gets a visualization. That
file sets `AOC_VIZ[N] = { watch: [tap names], play(el, trace, { input, speed, onPos, onLine }) }`,
where `trace` holds `[name, value, line]` for each watched write, and `play`
returns `{ stop(), toggle() }`.
