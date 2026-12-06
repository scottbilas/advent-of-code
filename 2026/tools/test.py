# /// script
# requires-python = ">=3.11"
# dependencies = ["docopt-ng==0.9.0"]
# ///
"""The cloud gate. Exits 0 only when everything is green.

For every promoted day (tests/dayN.checks): native perl stdout == JS runtime
stdout, both match the answers, nothing crashes and no answer is blank. Also
runtime/t/*.pl (input t/NAME.in) must run cleanly with native == js, and
web/data.js must be fresh.

Usage:
  test.py [--all] [<day>...]
  test.py [--all] --last

Options:
  --last  Only the newest promoted day (plus runtime/t and data.js): the quick
          check while working on a day. Run it without options for the full
          regression.
  --all   Also the Solver's own tests, aoc/dayN.solver.t, in native perl only
          and untimed. The repo-wide run uses this; the orchestrator and the
          loops care only about the solutions, so they leave it off.
"""

import sys

from docopt import docopt

import aoclib
import bake_site


def check_day(day: int, solver_tests: bool) -> int:
    path = aoclib.ROOT / "tests" / f"day{day}.checks"
    if not path.is_file():
        sys.exit(f"day {day} isn't promoted (no {path})")
    script = aoclib.solver(day)
    blocks = aoclib.parse_checks(path, day)
    bad = 0
    try:
        for b in blocks:
            inp = aoclib.input_file(b)
            runs = {"native": aoclib.native(script, inp), "js": aoclib.js(script, inp)}
            why = [f"{k} exit status {r.exit}" for k, r in runs.items() if r.exit]
            why += [f"{k} output has CR (should be LF)" for k, r in runs.items() if "\r" in r.out]
            if runs["native"].out != runs["js"].out:
                why.append("native and js output differ")
            for p in (1, 2):
                why += [f"{k} p{p} is blank" for k, r in runs.items() if r.answers.get(p) == ""]
                # a promoted day is finished: every part it has must be printed
                if p <= aoclib.part_count(day):
                    why += [f"{k} p{p} missing" for k, r in runs.items() if p not in r.answers]
                if (want := b.answers.get(p)) is not None:
                    why += [f"{k} p{p} {r.answers.get(p, '-')} != {want}" for k, r in runs.items() if r.answers.get(p) != want]
            n, j = runs["native"], runs["js"]
            print(f"{'FAIL' if why else 'ok':<4} day{day:<3} {b.name:<21} native {n.ms:5d}ms  js {j.ms:5d}ms"
                  + (f"  ({'; '.join(why)})" if why else ""))
            if why:
                bad += 1
                for k, r in runs.items():
                    for line in (r.out + r.err).splitlines():
                        print(f"     {k + ':':<8}{line}")
    finally:
        aoclib.cleanup(blocks)
    if solver_tests and (t := script.with_suffix(".t")).is_file():
        r = aoclib.native(t, None)
        print(f"{'FAIL' if r.exit else 'ok':<4} day{day:<3} {t.name}")
        if r.exit:
            bad += 1
            for line in (r.out + r.err).splitlines():
                print(f"     {line}")
    return bad


def check_regressions() -> int:
    """Native perl is the only oracle; any crash fails, even an identical one."""
    bad = 0
    for pl in sorted((aoclib.ROOT / "runtime" / "t").glob("*.pl")):
        inp = pl.with_suffix(".in")
        inp = inp if inp.is_file() else None   # no file: stdin, which is the null device
        runs = {"native": aoclib.native(pl, inp), "js": aoclib.js(pl, inp)}
        why = [f"{k} exit status {r.exit}" for k, r in runs.items() if r.exit]
        why += [f"{k} output has CR (should be LF)" for k, r in runs.items() if "\r" in r.out]
        if runs["native"].out != runs["js"].out:
            why.append("native and js output differ")
        n, j = runs["native"], runs["js"]
        print(f"{'FAIL' if why else 'ok':<4} t/{pl.stem:<26} native {n.ms:5d}ms  js {j.ms:5d}ms"
              + (f"  ({'; '.join(why)})" if why else ""))
        if why:
            bad += 1
            for k, r in runs.items():
                for line in (r.out + r.err).splitlines():
                    print(f"     {k + ':':<8}{line}")
    return bad


def main() -> int:
    args = docopt(__doc__)
    days = [int(d) for d in args["<day>"]] or aoclib.promoted_days()
    if args["--last"]:
        days = days[-1:]
    bad = sum(check_day(d, args["--all"]) for d in days) + check_regressions()

    if bake_site.build() != (bake_site.read(bake_site.OUT) or ""):
        print("FAIL web/data.js is stale: run uv run tools/bake_site.py")
        bad += 1
    else:
        print("ok   web/data.js is up to date")

    print(f"{bad} failing" if bad else "all green")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
