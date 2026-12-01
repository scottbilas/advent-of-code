# /// script
# requires-python = ">=3.11"
# ///
"""uv run tools/check.py N [--js]  -- MY command. Runs dayN against its checks:
~/.aoc-private/2026/dayN.checks while in progress, tests/dayN.checks once promoted."""

import sys

import aoclib


def main() -> int:
    args = sys.argv[1:]
    use_js = "--js" in args
    days = [a for a in args if a.isdigit()]
    if not days:
        sys.exit("usage: uv run tools/check.py N [--js]")
    day = int(days[0])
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
