# AoC 2026

The rules are in [RULES.md](RULES.md). This file covers the commands.

## Commands (run from `2026/`)

| Command | Who runs it | What it does |
|---|---|---|
| `tools/check N` | me | Runs `aoc/dayN.solver.pl` (native perl) against `~/.aoc-private/2026/dayN.checks`, or against `tests/dayN.checks` once promoted |
| `tools/check N --js` | me | The same, using the JS runtime |
| `tools/test [N...]` | cloud | The gate: for every promoted day, native = JS = answers |
| `node runtime/cli.js aoc/dayN.solver.pl [input]` | anyone | Runs a solution with the JS runtime |
| `python3 -m http.server` | anyone | Serves the site at `http://localhost:8000/web/` |

## Promote a day

```
cp ~/.aoc-private/2026/dayN.checks tests/
# also add aoc/dayN.results.md (the puzzle text) and list the day in web/days.json
git add aoc/dayN.* tests/dayN.checks && git commit -m "2026 Day N"
```

## Runtime

`runtime/` has `lexer.js` → `parser.js` → `interp.js`, with `perl.js` as the
entry point. Anything that isn't implemented yet fails with
`unsupported <thing> at line N`. That error is what the next round of runtime
work starts from.

`run(source, { input, write, taps })`: `taps.write(name, value, line)` is called
on every scalar assignment. The site's visualizations are built on it.

## Site

`web/` is static, with no build step. `web/days.json` lists the days. A day with
`"viz": true` has `web/viz/dayN.js`, which exports
`{ watch: [names], play(el, trace, { speed, onPos, onLine }) }`. `trace` holds
the `[name, value, line]` writes to the watched variables.
