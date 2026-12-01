# /// script
# requires-python = ">=3.11"
# ///
"""uv run ralph/loop.py ROLE [--max N]  -- runs ralph/ROLE.md in fresh `claude -p`
sessions, one pass at a time, committing after each pass, until a pass replies DONE.
Stops (leaving the tree as is, uncommitted) if a pass edits a path outside the
prompt's "may edit:" line, or after two passes in a row change nothing.
RALPH_MODEL / RALPH_EFFORT override the default haiku / medium."""

import argparse
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.stdout.reconfigure(newline="\n")  # the repo is LF everywhere, Windows included
REPO = HERE.parent.parent


def git(*args: str) -> str:
    return subprocess.run(["git", *args], cwd=REPO, check=True, capture_output=True, text=True).stdout


def changed_paths() -> list[str]:
    paths = []
    for entry in git("status", "--porcelain", "-z", "--untracked-files=all").split("\0"):
        if entry:
            paths.append(entry[3:])
    return paths


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("role")
    ap.add_argument("--max", type=int, default=10)
    a = ap.parse_args()

    prompt_file = HERE / f"{a.role}.md"
    if not prompt_file.is_file():
        sys.exit(f"no {prompt_file}")
    prompt = prompt_file.read_text(encoding="utf-8")
    m = re.search(r"<!--\s*may edit:\s*(.*?)\s*-->", prompt) or sys.exit(f"{prompt_file} has no <!-- may edit: ... --> line")
    may = m[1].split()

    claude = shutil.which("claude") or sys.exit("claude isn't on PATH")
    if changed_paths():
        sys.exit("working tree isn't clean; commit or stash first")

    model = os.environ.get("RALPH_MODEL", "haiku")
    effort = os.environ.get("RALPH_EFFORT", "medium")
    idle = 0
    for n in range(1, a.max + 1):
        print(f"=== {a.role} pass {n} ({model}, {effort})", flush=True)
        # The prompt goes in on stdin: Windows command lines are short and quote badly.
        p = subprocess.run(
            [claude, "-p", "--model", model, "--effort", effort,
             "--permission-mode", "acceptEdits", "--allowedTools", "Read,Edit,Write,Bash,Glob,Grep"],
            cwd=REPO, input=prompt, capture_output=True, text=True, encoding="utf-8",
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
            git("commit", "-q", "-m", f"2026 {a.role} (Ralph pass {n}): {subject}\n\nCo-Authored-By: Claude <noreply@anthropic.com>")
            idle = 0
        else:
            idle += 1

        if re.search(r"^DONE\s*\Z", out, re.M):
            print(f"=== {a.role}: DONE after {n} pass{'es' if n > 1 else ''}")
            return 0
        if idle >= 2:
            print(f"=== {a.role}: two passes in a row changed nothing; stopping")
            return 1
    print(f"=== {a.role}: still not DONE after {a.max} passes")
    return 1


if __name__ == "__main__":
    sys.exit(main())
