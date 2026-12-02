# /// script
# requires-python = ">=3.11"
# dependencies = ["docopt-ng==0.9.0"]
# ///
"""Run ralph/<role>.md in fresh `claude -p` sessions, one pass at a time,
committing after each pass, until a pass replies DONE.

Stops (leaving the tree as is, uncommitted) if a pass edits a path outside the
prompt's "may edit:" line, or after two passes in a row change nothing.
RALPH_MODEL / RALPH_EFFORT override the default haiku / medium.

Usage:
  loop.py <role> [--max=<n>]

Options:
  --max=<n>  Most passes to run [default: 10].
"""

import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

from docopt import docopt

HERE = Path(__file__).resolve().parent
YEAR_DIR = HERE.parent
sys.stdout.reconfigure(newline="\n")  # the repo is LF everywhere, Windows included
REPO = HERE.parent.parent


def git(*args: str) -> str:
    return subprocess.run(["git", *args], cwd=REPO, check=True, capture_output=True, text=True).stdout


def changed_paths() -> list[str]:
    """Every path a change touches, including the source of a rename or copy,
    which -z output gives as its own record after the destination."""
    records = iter(git("status", "--porcelain", "-z", "--untracked-files=all").split("\0"))
    paths = []
    for rec in records:
        if rec:
            paths.append(rec[3:])
            if "R" in rec[:2] or "C" in rec[:2]:
                paths.append(next(records))
    return paths


def main() -> int:
    args = docopt(__doc__)
    role, max_passes = args["<role>"], int(args["--max"])

    prompt_file = HERE / f"{role}.md"
    if not prompt_file.is_file():
        sys.exit(f"no {prompt_file}")
    prompt = prompt_file.read_text(encoding="utf-8")
    m = re.search(r"<!--\s*may edit:\s*(.*?)\s*-->", prompt) or sys.exit(f"{prompt_file} has no <!-- may edit: ... --> line")
    may = m[1].split()

    claude = shutil.which("claude") or sys.exit("claude isn't on PATH")
    if changed_paths():
        sys.exit("working tree isn't clean; commit or stash first")

    # Passes run unattended, so pre-approve only what the roles need, for both shells
    # (Bash, and PowerShell on Windows), and keep them away from the AoC login.
    # uv only for the gate tools: login.py and get.py hold the AoC login and talk to the site.
    tools = ["test.py", "bake_site.py", "webcheck.py"]
    commands = [f"uv run tools/{t}*" for t in tools] + ["perl *", "node *", "git status*", "git diff*", "git log*", "git checkout -- *"]
    allowed = ["Read", "Edit", "Write", "Glob", "Grep"] + [f"{shell}({c})" for shell in ("Bash", "PowerShell") for c in commands]
    denied = ["WebFetch", "WebSearch"] + [f"{t}({p})" for t in ("Read", "Edit") for p in ("~/.aoc-private/**", "~/.adventofcode.session")]

    model = os.environ.get("RALPH_MODEL", "haiku")
    effort = os.environ.get("RALPH_EFFORT", "medium")
    idle = 0
    for n in range(1, max_passes + 1):
        print(f"=== {role} pass {n} ({model}, {effort})", flush=True)
        # The prompt goes in on stdin: Windows command lines are short and quote badly.
        p = subprocess.run(
            [claude, "-p", "--model", model, "--effort", effort, "--permission-mode", "acceptEdits",
             "--allowedTools", *allowed, "--disallowedTools", *denied],
            cwd=YEAR_DIR, input=prompt, capture_output=True, text=True, encoding="utf-8",
        )
        out = p.stdout
        print(out.rstrip(), flush=True)
        if p.returncode:
            print(p.stderr.rstrip())
            print(f"=== claude exited with {p.returncode}; stopping")
            return 1

        changed = changed_paths()
        if bad := [f for f in changed if not any(f.startswith(m) for m in may)]:
            print(f"=== pass {n} edited paths it may not ({' '.join(bad)}); stopping, nothing committed")
            return 2
        if changed:
            subject = next((l for l in out.splitlines() if l.strip() and l.strip() != "DONE"), "changes")[:72]
            git("add", "-A", *may)
            git("commit", "-q", "-m", f"{HERE.parent.name} {role} (Ralph pass {n}): {subject}\n\nCo-Authored-By: Claude <noreply@anthropic.com>")
            idle = 0
        else:
            idle += 1

        if re.search(r"^DONE\s*\Z", out, re.M):
            print(f"=== {role}: DONE after {n} pass{'es' if n > 1 else ''}")
            return 0
        if idle >= 2:
            print(f"=== {role}: two passes in a row changed nothing; stopping")
            return 1
    print(f"=== {role}: still not DONE after {max_passes} passes")
    return 1


if __name__ == "__main__":
    sys.exit(main())
