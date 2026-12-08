"""Shared helpers for a year's tools. Standard library only, so every PEP 723
script next to it can import it."""

import os
import re
import subprocess
import sys
import tempfile
import time
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent          # the year folder, e.g. 2026/
YEAR = int(ROOT.name)                                   # so next year is a copy of this folder

# The repo is LF everywhere; on Windows, Python would print CRLF when redirected.
for _stream in (sys.stdout, sys.stderr):
    _stream.reconfigure(newline="\n")

# Perl on Windows defaults to a CRLF-translating I/O layer; this makes it print LF like everywhere else.
PERL_ENV = {**os.environ, "PERLIO": "perlio"}
PRIVATE = ROOT / "private"                              # gitignored, and the Solver may not read it


def rot47(text: str) -> str:
    """Committed inputs and samples are only obfuscated, so the site never carries them as readable text. Its own
    inverse, and it compresses like the original. web/app.js has the same."""
    return text.translate({c: 33 + (c - 33 + 47) % 94 for c in range(33, 127)})


def committed_checks(day: int) -> Path:
    return ROOT / "tests" / f"day{day}.checks.txt"


def committed_input(day: int) -> Path:
    return ROOT / "aoc" / f"day{day}.input.txt"


def private_input(day: int) -> Path:
    return PRIVATE / f"day{day}.input.txt"


def checks_path(day: int) -> Path | None:
    """Promoted checks win: once a day is frozen, tests/ is the truth, whatever
    happens to the private copy."""
    for p in (committed_checks(day), PRIVATE / f"day{day}.checks"):
        if p.is_file():
            return p
    return None


def promoted_days() -> list[int]:
    return sorted(int(m[1]) for p in (ROOT / "tests").glob("day*.checks.txt")
                  if (m := re.fullmatch(r"day(\d+)\.checks\.txt", p.name)))


def input_text(day: int) -> str:
    if committed_checks(day).is_file():
        return rot47(committed_input(day).read_text(encoding="utf-8"))
    return private_input(day).read_text(encoding="utf-8")


@dataclass
class Block:
    name: str
    input: str = ""
    file: Path | None = None
    answers: dict = field(default_factory=dict)   # {1: "...", 2: "..."}


def parse_checks(path: Path, day: int) -> list[Block]:
    """'== name' starts a block whose lines are input, verbatim (AoC grids are
    full of '#'); '-- p1 answer' records an answer. The block named 'input'
    uses the real input."""
    text = path.read_text(encoding="utf-8")
    if path == committed_checks(day):
        text = rot47(text)
    blocks: list[Block] = []
    lines: list[list[str]] = []
    for n, line in enumerate(text.splitlines(), 1):
        if m := re.match(r"==\s*(\S+)", line):
            blocks.append(Block(m[1]))
            lines.append([])
        elif m := re.match(r"--\s*p([12])\s+(\S+)", line):
            if not blocks:
                raise SystemExit(f"{path}:{n}: answer outside a block")
            blocks[-1].answers[int(m[1])] = m[2]
        elif blocks:
            lines[-1].append(line)
    for b, ls in zip(blocks, lines):
        while ls and not ls[-1].strip():   # trailing blank lines separate blocks
            ls.pop()
        b.input = input_text(day) if b.name == "input" else "".join(l + "\n" for l in ls)
    return blocks


def input_file(b: Block) -> Path:
    if b.file:
        return b.file
    # delete=False and closed before use: Windows can't reopen an open temp file.
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", newline="\n", suffix=".txt", delete=False) as f:
        f.write(b.input)
    b.file = Path(f.name)
    return b.file


def cleanup(blocks: list[Block]) -> None:
    for b in blocks:
        if b.file:
            b.file.unlink(missing_ok=True)


@dataclass
class Run:
    out: str
    answers: dict
    ms: int
    exit: int
    err: str


def run(cmd: list[str], env: dict | None = None, timeout: float | None = None) -> Run:
    """Raises subprocess.TimeoutExpired, with the child killed, past timeout seconds."""
    t = time.perf_counter()
    p = subprocess.run(cmd, stdin=subprocess.DEVNULL, capture_output=True, env=env, timeout=timeout)
    ms = int((time.perf_counter() - t) * 1000)
    out = p.stdout.decode("utf-8", "replace")
    answers = {int(m[1]): m[2] for m in re.finditer(r"^([12]):[ \t]*(.*?)[ \t]*$", out, re.M)}
    return Run(out, answers, ms, p.returncode, p.stderr.decode("utf-8", "replace"))


def native(script: Path, inp: Path | None, timeout: float | None = None) -> Run:
    return run(["perl", str(script)] + ([str(inp)] if inp else []), PERL_ENV, timeout)


def js(script: Path, inp: Path | None) -> Run:
    return run(["node", str(ROOT / "runtime" / "cli.js"), str(script)] + ([str(inp)] if inp else []))


def part_count(day: int) -> int:
    """The event's last day has one part: day 12 from 2025, day 25 before."""
    return 1 if day == (12 if YEAR >= 2025 else 25) else 2


def solver(day: int) -> Path:
    return ROOT / "aoc" / f"day{day}.solver.pl"

