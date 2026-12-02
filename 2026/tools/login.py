# /// script
# requires-python = ">=3.11"
# dependencies = ["docopt-ng==0.9.0", "playwright==1.63.0"]
# ///
"""Log in to adventofcode.com in a browser window and save the `session`
cookie to ~/.adventofcode.session, where get.py looks for it.

Log in by hand in the window that opens; it closes by itself once AoC has
logged you in. The browser keeps its own profile in
~/.aoc-private/browser-profile, so later runs are usually logged in already and
finish at once. That folder holds your AoC login: keep it private, and delete
it to log out.

Uses the installed Microsoft Edge on Windows, otherwise Playwright's Chromium.
First run without Edge: uv run --with playwright==1.63.0 playwright install chromium

Usage:
  login.py [--timeout=<minutes>]
  login.py --check

Options:
  --timeout=<minutes>  How long to wait for the login [default: 5].
  --check              Don't open a browser: make one request with the saved
                       cookie and say whether it still works.
"""

import datetime
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

from docopt import docopt

import aoclib

BASE = "https://adventofcode.com"
COOKIE = Path.home() / ".adventofcode.session"
PROFILE = Path.home() / ".aoc-private" / "browser-profile"
AGENT = f"github.com/scottbilas/advent-of-code/blob/dev/{aoclib.YEAR}/tools/login.py"
INSTALL = "uv run --with playwright==1.63.0 playwright install chromium"


def launch(pw, headless: bool):
    from playwright.sync_api import Error

    channels = ["msedge", "chrome", None]  # an installed browser first: no download needed
    for channel in channels:
        # One profile per browser: Edge and Chromium are different versions and needn't agree on its format.
        profile = PROFILE / (channel or "chromium")
        try:
            return pw.chromium.launch_persistent_context(
                profile,
                channel=channel,
                headless=headless,
                no_viewport=True,
                # Google's OAuth refuses browsers that announce automation ("This browser may not be secure").
                ignore_default_args=["--enable-automation"],
                args=["--disable-blink-features=AutomationControlled"],
            )
        except Error as e:
            last = e
    sys.exit(f"{str(last).splitlines()[0]}\n\nNo browser to log in with. Install one: {INSTALL}")


def capture(base: str = BASE, timeout: float = 300, headless: bool = False) -> str:
    """Open base's login page and wait for its session cookie (HttpOnly, so it's read from the context, not the page)."""
    from playwright.sync_api import Error, sync_playwright

    with sync_playwright() as pw:
        context = launch(pw, headless)
        try:
            page = context.pages[0] if context.pages else context.new_page()
            page.goto(f"{base}/auth/login")
            deadline = time.monotonic() + timeout
            while time.monotonic() < deadline:
                if session := next((c["value"] for c in context.cookies(base) if c["name"] == "session"), None):
                    return session
                time.sleep(1)
        except Error as e:
            if "closed" in str(e):
                sys.exit("The browser was closed before the login finished.")
            raise
        finally:
            try:
                context.close()
            except Error:
                pass
    sys.exit(f"Gave up after {timeout / 60:g} minutes without a login. Run it again, or give it more --timeout.")


def check(cookie: str, base: str = BASE) -> tuple[bool, str]:
    """One request for a day 1 input: 200 when logged in, 400 (or a redirect) when not."""
    now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-5)))
    year = aoclib.YEAR if now >= datetime.datetime(aoclib.YEAR, 12, 1, tzinfo=now.tzinfo) else aoclib.YEAR - 1
    url = f"{base}/{year}/day/1/input"
    contact = os.environ.get("AOC_CONTACT")
    req = urllib.request.Request(
        url, headers={"Cookie": f"session={cookie}", "User-Agent": AGENT + (f" by {contact}" if contact else "")}
    )

    class NoRedirects(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *args):
            return None

    try:
        with urllib.request.build_opener(NoRedirects).open(req, timeout=30) as r:
            return r.status == 200, f"{r.status} from {url}"
    except urllib.error.HTTPError as e:
        return False, f"{e.code} from {url}"


def main() -> int:
    args = docopt(__doc__)
    if args["--check"]:
        if not COOKIE.is_file():
            sys.exit(f"No {COOKIE}. Run: uv run tools/login.py")
        ok, detail = check(COOKIE.read_text(encoding="utf-8").strip())
        print(f"The saved session cookie works ({detail})." if ok else f"The saved session cookie doesn't work ({detail}). Run: uv run tools/login.py")
        return 0 if ok else 1

    try:
        timeout = float(args["--timeout"]) * 60
    except ValueError:
        sys.exit(f"--timeout wants minutes, not {args['--timeout']!r}")
    print(f"Log in to adventofcode.com in the browser window (waiting up to {timeout / 60:g} minutes).")
    session = capture(timeout=timeout)
    # Owner-only from the moment it exists: it's a login credential.
    fd = os.open(COOKIE, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    os.chmod(COOKIE, 0o600)  # an existing file keeps its old mode through O_CREAT
    with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as f:
        f.write(session + "\n")
    print(f"Saved the session cookie to {COOKIE}. Your login stays in {PROFILE}; delete that folder to log out.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
