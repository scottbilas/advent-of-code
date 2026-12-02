# /// script
# requires-python = ">=3.11"
# dependencies = ["docopt-ng==0.9.0", "markdownify==1.1.0"]
# ///
"""Download a day: the input into the repo, the puzzle text (and a checks
template, the first time) into the private folder, where the Solver can't see them.

Does what aoc-cli's `download -m` does: fetch the page with the session cookie,
keep what's inside <main>, convert that HTML to markdown. Unlike aoc-cli, it
drops the answer form and the share links.

Run it again after part 1 is accepted to pick up part 2's text. The input is
only downloaded once.

Usage:
  get.py [<day>]

The day defaults to today's puzzle (puzzles unlock at midnight UTC-5).

Needs your adventofcode.com `session` cookie in ~/.adventofcode.session.
`uv run tools/login.py` gets it (you log in once in a browser window it opens);
it expires after about a month, and a 400 or 500 reply means run it again.
AoC asks automated tools to say who they are: set AOC_CONTACT (an email, say)
to add it to the User-Agent.
"""

import datetime
import html
import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

from docopt import docopt
from markdownify import markdownify

import aoclib

YEAR = aoclib.YEAR
COOKIE = Path.home() / ".adventofcode.session"
AGENT = f"github.com/scottbilas/advent-of-code/blob/dev/{YEAR}/tools/get.py"


class NoRedirects(urllib.request.HTTPRedirectHandler):
    # Like aoc-cli: an expired cookie should fail, not quietly land on the login page.
    def redirect_request(self, *args):
        return None


def fetch(path: str) -> str:
    cookie = COOKIE.read_text(encoding="utf-8").strip() if COOKIE.is_file() else sys.exit(f"no {COOKIE}: run uv run tools/login.py")
    contact = os.environ.get("AOC_CONTACT")
    req = urllib.request.Request(
        f"https://adventofcode.com/{YEAR}/day/{path}",
        headers={"Cookie": f"session={cookie}", "User-Agent": AGENT + (f" by {contact}" if contact else "")},
    )
    try:
        with urllib.request.build_opener(NoRedirects).open(req, timeout=30) as r:
            return r.read().decode("utf-8")
    except urllib.error.HTTPError as e:
        hint = " (the session cookie has probably expired: run uv run tools/login.py)" if e.code in (302, 400, 500) else ""
        sys.exit(f"{e.code} from adventofcode.com for day/{path}{hint}")


def puzzle_markdown(page: str) -> tuple[str, str | None]:
    """<main> as markdown, plus the first example block for the checks template."""
    main = re.search(r"(?is)<main>(.*)</main>", page) or sys.exit("no <main> in the puzzle page")
    main = re.sub(r"(?is)<script.*?</script>|<form.*?</form>|<p>[^<]*<span class=\"share\">.*?</p>", "", main[1])
    # markdownify drops <em> inside inline code, where AoC highlights the numbers that matter.
    main = re.sub(r"(?is)(?<!<pre>)<code>(.*?)</code>", lambda m: "<code>" + re.sub(r"(?i)</?em>", "*", m[1]) + "</code>", main)
    main = main.replace("\n</code></pre>", "</code></pre>")  # or the code block ends in a blank line
    md = markdownify(main, heading_style="UNDERLINED", bullets="*").strip() + "\n"
    pre = re.search(r"(?is)<pre><code>(.*?)</code></pre>", main)
    return md, html.unescape(re.sub(r"<[^>]+>", "", pre[1])) if pre else None


CHECKS_TEMPLATE = """\
# Day {day} checks. Only check.py reads this; the Solver never sees it.
#
# "== name" starts a block. Every line after it, up to the next "==", is input,
# taken verbatim ('#' is fine in there; trailing blank lines are dropped).
# "-- p1 ANSWER" and "-- p2 ANSWER" give the expected answers; leave one out to
# just print what the solution says. The block named "input" uses the real
# input file and has no lines of its own. Comments only up here, before the
# first block.
#
# The sample below is the puzzle's first example, copied by get.py. Check it,
# fill in the answer, and add blocks of your own as you go.

== sample
{sample}-- p1 ?

== input
"""


def main() -> int:
    args = docopt(__doc__)
    now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-5)))
    day = int(args["<day>"] or (now.day if now.month == 12 and now.year == YEAR else 0))
    if not 1 <= day <= 25:
        sys.exit("which day? (no puzzle today)")

    inp = aoclib.ROOT / "aoc" / f"day{day}.input.txt"
    if inp.is_file():
        print(f"have  {inp}")
    else:
        inp.parent.mkdir(parents=True, exist_ok=True)
        inp.write_text(fetch(f"{day}/input"), encoding="utf-8", newline="\n")
        print(f"wrote {inp}")

    md, sample = puzzle_markdown(fetch(str(day)))
    aoclib.PRIVATE.mkdir(parents=True, exist_ok=True)
    puzzle = aoclib.PRIVATE / f"day{day}.md"
    puzzle.write_text(md, encoding="utf-8", newline="\n")
    print(f"wrote {puzzle}")

    checks = aoclib.PRIVATE / f"day{day}.checks"
    if checks.is_file():
        print(f"have  {checks}")
    else:
        sample = (sample or "").rstrip("\n") + "\n" if sample else ""
        checks.write_text(CHECKS_TEMPLATE.format(day=day, sample=sample), encoding="utf-8", newline="\n")
        print(f"wrote {checks}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
