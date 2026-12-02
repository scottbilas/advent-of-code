# /// script
# requires-python = ">=3.11"
# dependencies = ["docopt-ng==0.9.0"]
# ///
"""Run a day's solution against its checks. My command, while solving.

Uses ~/.aoc-private/YEAR/dayN.checks while in progress, tests/dayN.checks once
promoted (from then on, edits to the private copy are ignored).

Usage:
  check.py <day> [--js]

Options:
  --js  Run with the JS runtime instead of native perl.
"""

import sys

from docopt import docopt

import aoclib


def main() -> int:
    args = docopt(__doc__)
    use_js = args["--js"]
    day = int(args["<day>"])
    path = aoclib.checks_path(day) or sys.exit(f"no checks file for day {day}")
    script = aoclib.solver(day)
    if not script.is_file():
        sys.exit(f"no {script.relative_to(aoclib.ROOT)}")

    print(f"day {day}  ({path})" + ("  [js runtime]" if use_js else ""))
    blocks = aoclib.parse_checks(path, day)
    bad = 0
    try:
        for b in blocks:
            r = (aoclib.js if use_js else aoclib.native)(script, aoclib.input_file(b))
            cols = []
            if r.exit:
                cols.append(f"FAIL exit status {r.exit}")
                bad += 1
            for p in (1, 2):
                want, have = b.answers.get(p), r.answers.get(p, "-")
                if have == "":
                    cols.append(f"p{p} FAIL blank answer"); bad += 1
                elif have == "-" and p == 1:  # part 2 may not be written yet; part 1 always is
                    cols.append("p1 FAIL no answer"); bad += 1
                elif want is None:
                    cols.append(f"p{p} {have:<16}")
                elif have == want:
                    cols.append(f"p{p} ok {have:<13}")
                else:
                    cols.append(f"p{p} FAIL {have} != {want}"); bad += 1
            print(f"  {b.name:<16} {'  '.join(cols)} {r.ms:6d}ms")
            for line in r.err.splitlines():
                print(f"      {line}")
    finally:
        aoclib.cleanup(blocks)
    print(f"{bad} failing" if bad else "all good")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
