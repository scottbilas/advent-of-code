# /// script
# requires-python = ">=3.11"
# dependencies = ["docopt-ng==0.9.0"]
# ///
"""Run a day's solution against my checks and say only whether each part
passed. The Solver's command: it never prints inputs, expected or actual
answers, or the solution's stderr.

Per block and part: ok, FAIL (wrong answer), no answer (none or blank),
ran (an answer, but nothing to compare it to); per block: error (nonzero exit)
or timeout.

Usage:
  blind_check.py <day> [--timeout=SECONDS]

Options:
  --timeout=SECONDS  Time limit per block, so a brute force can't hang on
                     the real input. [default: 10]
"""

import subprocess
import sys
from pathlib import Path

from docopt import docopt

# Lives in aoc/, not tools/: the Solver's settings deny tools/, and Claude Code checks a `uv run` script's path against
# Read denies. Python's own import isn't subject to them.
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
import aoclib  # noqa: E402


def status(want: str | None, have: str | None) -> str:
    if not have:
        return "no answer"
    if want is None:
        return "ran"
    return "ok" if have == want else "FAIL"


def main() -> int:
    args = docopt(__doc__)
    day = int(args["<day>"])
    timeout = float(args["--timeout"])
    path = aoclib.checks_path(day) or sys.exit(f"no checks file for day {day}")
    script = aoclib.solver(day)
    if not script.is_file():
        sys.exit(f"no {script.relative_to(aoclib.ROOT)}")

    blocks = aoclib.parse_checks(path, day)
    bad = 0
    try:
        for b in blocks:
            try:
                r = aoclib.native(script, aoclib.input_file(b), timeout)
            except subprocess.TimeoutExpired:
                cols = [f"timeout ({timeout:g}s)"]
            else:
                if r.exit:
                    cols = ["error"]
                else:
                    # Part 2 may not be written yet, so its missing answer only counts if a check expects one.
                    parts = [p for p in (1, 2) if p == 1 or p in b.answers or p in r.answers]
                    cols = [f"p{p} {status(b.answers.get(p), r.answers.get(p))}" for p in parts]
            bad += sum(not c.endswith(("ok", "ran")) for c in cols)
            print(f"  {b.name:<16} {'  '.join(cols)}")
    finally:
        aoclib.cleanup(blocks)
    print(f"{bad} failing" if bad else "all good")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
