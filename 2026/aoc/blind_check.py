# /// script
# requires-python = ">=3.11"
# dependencies = ["docopt-ng==0.9.0"]
# ///
"""Run a day's solution against my checks and say only whether each part
passed. The Solver's command: it never prints inputs, expected answers or sample
answers itself. It does print the solution's stderr under each block, for
debugging.

Runs every block of the checks, or only the one named BLOCK.

Per block and part: ok, FAIL (wrong answer), no answer (none or blank),
ran <answer> (the solution's answer for the real input, which has nothing to
compare it to; the input only, as a sample lists just the parts it has answers
for); per block: error (nonzero exit) or timeout.
Each block's run time follows it, and the last line repeats all the times, so
that line alone is enough to report.

Usage:
  blind_check.py <day> [<block>] [--answers] [--timeout=SECONDS]

Options:
  --answers          Also print what the solution answers for the real input.
  --timeout=SECONDS  Time limit per block, so a brute force can't hang on
                     the real input. [default: 10]
"""

import subprocess
import sys
import time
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
        return f"ran {have}"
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
    if name := args["<block>"]:
        names = ", ".join(b.name for b in blocks)
        blocks = [b for b in blocks if b.name == name] or sys.exit(f"no block {name}; there are: {names}")
    bad = 0
    times = []
    answers = {}
    try:
        for b in blocks:
            input_path = aoclib.input_file(b)
            start = time.perf_counter()
            try:
                r = aoclib.native(script, input_path, timeout)
            except subprocess.TimeoutExpired as e:
                err = (e.stderr or b"").decode("utf-8", "replace")
                cols = [f"timeout ({timeout:g}s)"]
            else:
                err = r.err
                if r.exit:
                    cols = ["error"]
                else:
                    # A sample may be for one part only, so what the solver prints for the other means nothing. The input
                    # also lists unrecorded answers; part 2 may not be written yet, so only its part 1 must be there.
                    unrecorded = {1, *r.answers} if b.name == "input" else set()
                    parts = [p for p in (1, 2) if p in b.answers or p in unrecorded]
                    cols = [f"p{p} {status(b.answers.get(p), r.answers.get(p))}" for p in parts]
                    if b.name == "input":
                        answers = r.answers
            elapsed = f"{time.perf_counter() - start:.2f}s"
            times.append(f"{b.name} {elapsed}")
            bad += sum(not (c.endswith("ok") or " ran " in c) for c in cols)
            print(f"  {b.name:<16} {'  '.join(cols)}  {elapsed}")
            for line in err.splitlines():
                print(f"    | {line}")
    finally:
        aoclib.cleanup(blocks)
    if args["--answers"]:
        print(f"input answers: {', '.join(f'{p}: {a}' for p, a in sorted(answers.items())) or 'none'}")
    print(f"{f'{bad} failing' if bad else 'all good'} ({', '.join(times)})")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
