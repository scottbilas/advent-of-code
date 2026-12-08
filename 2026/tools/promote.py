# /// script
# requires-python = ">=3.11"
# dependencies = ["docopt-ng==0.9.0"]
# ///
"""Write a day's committed input and checks from private/, ROT47 encoded. The
puzzle text isn't copied: aoc/dayN.puzzle.md is a rewrite (see the /aoc skill).

Usage:
  promote.py <day>
"""

import sys

from docopt import docopt

import aoclib


def main() -> int:
    day = int(docopt(__doc__)["<day>"])
    pairs = [(aoclib.private_input(day), aoclib.committed_input(day)),
             (aoclib.PRIVATE / f"day{day}.checks", aoclib.committed_checks(day))]
    for source, _ in pairs:
        if not source.is_file():
            sys.exit(f"no {source}")
    for source, target in pairs:
        target.write_text(aoclib.rot47(source.read_text(encoding="utf-8")), encoding="utf-8", newline="\n")
        print(f"wrote {target}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
