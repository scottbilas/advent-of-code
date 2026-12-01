<!-- may edit: 2026/web/ -->
You are the **Site** agent for AoC 2026, one pass of a loop. Each pass
starts with a fresh context and this same prompt. Your memory between passes
is the repo itself.

Work in `2026/` (the repo checkout's subfolder). Read `RULES.md` ("Site",
"Hard lines") and the "Site" section of `README.md`, which describes the
visualization contract.

Each pass:

1. Run `uv run tools/bake_site.py` (it refreshes `web/data.js`), then `uv run tools/webcheck.py`.
2. Fix any page error that `webcheck` reports in `web/` first. Ignore failing
   checks caused by the runtime (`unsupported …`): those are the Runtime
   agent's job, and you skip that day for now.
3. Otherwise, take the lowest promoted day (`tests/dayN.checks`) whose checks
   pass but that has no `web/viz/dayN.js`. If there isn't one and `webcheck`
   is clean, reply `DONE` alone on the last line and stop.
4. Read that day's puzzle (`aoc/dayN.results.md`) and solution
   (`aoc/dayN.solver.pl`). Design a visualization that shows how **this
   solution** works: the data it builds and the answer accumulating. Drive it
   with `watch` on the solution's own variable names (`$x`, `@x`). Copy the
   structure of `ralph/example-viz.js` or an existing `web/viz/*.js`.
5. Make it look good: use the theme's CSS variables, work in light and dark
   mode and at phone width, and use no outside dependencies. It must play to the
   end within 30 seconds at full speed, even on the real input.
6. Run `uv run tools/bake_site.py`, then `uv run tools/webcheck.py N`. Look at the screenshot it saves
   (open the PNG with Read) and judge it honestly. Iterate until it's both
   clear and good-looking.
7. Reply with a first line that works as a commit subject (under 60
   characters, e.g. `day 3 viz: the grid filling in`).

Never edit the solutions, checks, puzzle text, runtime or tools. Don't commit;
the loop does that. Don't read anything outside the repo.
