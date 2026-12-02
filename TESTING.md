# Testing

How to run each year's tests, what's skipped as slow, and what's known to fail.
Verified on Linux (Ubuntu 24.04), except the LINQPad solvers, which need `lprun` (Windows only).

## Running

| Year | Language | Command (from the year's directory unless noted) |
|------|----------|---------|
| 2016 | Python | `python -m pytest` (in `2016/aoc`) |
| 2017 | C# / LINQPad | `dotnet test aoc` and `dotnet test libaoc.tests` |
| 2018 | C# / LINQPad | `dotnet test aoc` and `dotnet test libaoc.tests` |
| 2019 | C# / LINQPad | `dotnet test aoc` and `dotnet test libaoc.tests` |
| 2020 | Go | `go test ./...` |
| 2021 | Python / Jupyter | `python -m pytest` |
| 2022 | TypeScript | `npm ci` once, then `npm test` |
| 2023 | Julia | `julia --project=. -e 'using Pkg; Pkg.instantiate()'` once, then `julia --project=. runtests.jl` (in `2023/aoc`) |
| 2024 | C# | `dotnet test aoc2024.csproj` (needs [OkTools](https://github.com/scottbilas/OkTools) cloned next to this repo) |
| 2025 | LINQPad | `dotnet test tests` |
| 2026 | Perl (+ JS runtime) | `uv run tools/test.py` (needs `uv`, `perl` and `node`; see `2026/README.md`) |
| shared | C# | `dotnet test libutils.tests` |

Slow tests are skipped by default; set `AOC_SLOW=1` to include them (see below).

The older .NET test projects target netcoreapp2.1/3.1. With only a newer runtime installed,
run them with `DOTNET_ROLL_FORWARD=Major`.

### LINQPad solvers

The 2017-2019 and 2025 day tests run each `.linq` solver with `lprun`, LINQPad's command-line
runner (Windows only). Without it on the PATH, those tests are skipped ("lprun not found"); the
C# tests in the same projects still run. 2017-2019 compare the output with the answers in the
day's results file; 2025's solvers check their own answers, so a day passes if it runs without
an exception.

### Prerequisites

Beyond each language's toolchain (.NET SDK, Python 3, Go, Node, Julia):

- **tesseract** - OCR in 2016 day 8, 2019 days 8 and 11 (via lprun), 2021. It needs the English
  language data too, which scoop installs separately (`scoop install tesseract-languages`, then a
  new shell for its `TESSDATA_PREFIX`); without it tesseract reads nothing.
- **graphviz** (`dot`) and **ImageMagick** (`magick`) - 2017 `RenderGraphViz` test.
  On ImageMagick 6 (e.g. Ubuntu), symlink `magick` to `convert`.
- Python packages: `pytest`, `iteration_utilities`, `Pillow`, `pytesseract` (2016);
  `nbclient`, `ipykernel`, `matplotlib`, `scipy`, `numpy`, `graphviz`, `pytesseract` (2021)

## Results grid

`python update_results.py [YEAR ...]` runs the solvers (every year by default), records each puzzle
part's status and each day's solve time in `<year>/results.json`, and redraws the grid in `README.md`
as linked images it writes to `results/` (`--readme` only redraws). A year
whose toolchain isn't available (e.g. `lprun` off Windows) keeps its previous results, as do slow days
unless `AOC_SLOW=1`. The format is documented at the top of the script.

## Slow tests (skipped by default)

| Year | Test | Time | Notes |
|------|------|------|-------|
| 2016 | day 11 | >45 min | never seen to finish |
| 2022 | day 16 | ~85 s | |
| 2022 | day 19 | >15 min | part 1 checks pass; part 2 never finished |
| 2023 | day 16 | >15 min | never seen to finish |

Already skipped by the author (`[Ignore("Very slow")]`): 2018 day 18 (two tests), 2018 day 19.

## Known failures

These fail because of the solver itself, which was left untouched. They're marked as expected
failures (strict: if one starts passing, the test fails so the entry gets removed).

| Year | Test | Reason |
|------|------|--------|
| 2016 | day 19 | part 2 unfinished: asserts on `solve2`, which is never defined |
| 2021 | day 19 | work in progress: a bare `SOLUTION2:` line in a code cell, and `getMarkdown` called with 2 args |
| 2021 | day 20 | part 2 gives 40212, expected 17965 (its part 2 sample check is commented out) |
| 2022 | day 10 | part 2's answer is read off rendered letters (`RUAKHBEK`); the solver checks against a placeholder `0` |
| 2022 | day 17 | calls `utils.parseBlocks(text, true)`, but `parseBlocks` takes one argument |

Already skipped or marked by the author: 2016 days 15 and 17 (no solver), 2017
`ExtensionsTests` (one test), 2018 day 12 and days without a `.linq` solver, 2018 day 22 and
`ExtensionsTests` (one test each), 2019 day 22 ("still WIP", now an `Assert.Ignore` rather
than a failing assertion), 2021 days with an empty results file, 2023 day 23 (no answers in
its results file yet; the solver doesn't run).

## Non-test changes

- 2019 `libaoc`: `IntCodeVM.tt` / `IntCodeVM.gen.cs` called `SelectStrings()`, which libutils
  had renamed to `SelectToStrings()`, so 2019 didn't compile.
- 2019 day solvers: their `.linq` NuGet references weren't pinned, so LINQPad pulled versions that
  no longer match libaoc's (morelinq 4's `Batch`, RoyT.AStar 3's namespace). They're now pinned to
  libaoc's versions. Days 7, 8 and 10 call `EnumerableEx.MinBy`/`MaxBy` explicitly, since .NET 6's
  own `MinBy`/`MaxBy` made the extension calls ambiguous; behavior is unchanged.
- 2016 day 5: part 1 called `solve1(input)` (the builtin) instead of `solve1(getinput())`.
- 2016 day 8: part 2 OCRs its rendered answer with tesseract, which (on tesseract 5) read the
  leading `Z` as `2`. It now upscales with hard edges then blurs, and runs tesseract in
  single-word mode with an A-Z whitelist, which reads correctly across a wide range of scale and
  border settings. The puzzle logic is unchanged.
