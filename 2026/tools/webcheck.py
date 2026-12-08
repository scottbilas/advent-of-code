# /// script
# requires-python = ">=3.11"
# dependencies = ["docopt-ng==0.9.0", "playwright==1.63.0"]
# ///
"""Open the site from file:// in headless Chromium and check every day (or the
given ones): no page errors, "Run all checks" shows no failure, and the viz (if
any) plays to the end. Saves a screenshot per day. Exits 0 only when all pass.

Uses an installed Edge or Chrome; without one, first run:
uv run --with playwright==1.63.0 playwright install chromium

Usage:
  webcheck.py [<day>...] [--shots=<dir>]

Options:
  --shots=<dir>  Where to save screenshots (default: aocYEAR-webcheck in the temp folder).
"""

import re
import sys
import tempfile
from pathlib import Path

from docopt import docopt
from playwright.sync_api import Error, TimeoutError, sync_playwright

import aoclib


def main() -> int:
    args = docopt(__doc__)
    shots = Path(args["--shots"]).resolve() if args["--shots"] else Path(tempfile.gettempdir()) / f"aoc{aoclib.YEAR}-webcheck"
    shots.mkdir(parents=True, exist_ok=True)
    url = (aoclib.ROOT / "web" / "index.html").as_uri()

    with sync_playwright() as pw:
        # An installed browser saves Playwright's own Chromium download; that copy is the fallback.
        for channel in ("msedge", "chrome", None):
            try:
                browser = pw.chromium.launch(channel=channel)
                break
            except Error as e:
                last = e
        else:
            sys.exit(f"{str(last).splitlines()[0]}\n\nNo browser found. Install Edge or Chrome, or: "
                     "uv run --with playwright==1.63.0 playwright install chromium")
        page = browser.new_page(viewport={"width": 1400, "height": 1200})
        errors: list[str] = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        # Web fonts are optional (the site falls back offline); a failed font load names its URL in the location.
        fonts = re.compile(r"fonts\.(googleapis|gstatic)")
        page.on("console", lambda m: m.type == "error"
                and not fonts.search(m.text + " " + (m.location or {}).get("url", ""))
                and errors.append(m.text))

        page.goto(url)
        baked = page.evaluate("(window.AOC_DATA ?? []).map(d => d.day)")
        days = [int(d) for d in args["<day>"]] or baked
        bad = 0
        # the site shows the latest day for an unknown one, which would check the wrong day
        for day in [d for d in days if d not in baked]:
            print(f"FAIL day{day}  not in web/data.js (not promoted, or run uv run tools/bake_site.py)")
            bad += 1
        days = [d for d in days if d in baked]
        if errors:  # the page itself is broken, whatever the days do
            print("FAIL page load")
            for e in errors:
                print(f"     page error: {e}")
            bad += 1
        for day in days:
            errors.clear()
            page.goto(f"{url}#day{day}")
            page.reload()
            page.wait_for_selector("#results tbody tr", timeout=30_000)
            has_viz = page.evaluate("!document.querySelector('#viz-panel').hidden")
            viz_done = None
            if has_viz:
                page.evaluate("document.querySelector('#viz-speed').value = 100")
                try:
                    page.wait_for_function(
                        """() => { const m = /^(\\d+) \\/ (\\d+)$/.exec(document.querySelector('#viz-pos').textContent);
                                   return m && m[1] === m[2]; }""", timeout=30_000)
                    viz_done = True
                except TimeoutError:
                    viz_done = False
            shot = shots / f"day{day}.png"
            page.screenshot(path=shot, full_page=True)
            page.click("#run-all")
            page.wait_for_function("document.querySelectorAll('#results tbody tr').length === document.querySelectorAll('.chip').length", timeout=60_000)
            rows = page.eval_on_selector_all(
                "#results tbody tr",
                "trs => trs.map(tr => ({ text: tr.innerText.replace(/\\t/g, '  '), bad: !!tr.querySelector('td.bad') }))")
            problems = [f"page error: {e}" for e in errors]
            problems += [f"check: {r['text']}" for r in rows if r["bad"]]
            if has_viz and not viz_done:
                problems.append("viz did not reach the end within 30s")
            print(f"{'FAIL' if problems else 'ok  '} day{day}  {len(rows)} checks{', viz' if has_viz else ''}  {shot}")
            for p in problems:
                print(f"     {p}")
            bad += bool(problems)
        browser.close()
    print(f"{bad} failing" if bad else "all green")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
