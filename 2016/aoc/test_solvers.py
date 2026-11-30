"""Test harness: runs each dayN/dayN.solver.py and fails if it exits non-zero.

The solvers check their own sample and puzzle answers with asserts, so a clean
exit means the day passes. Run with: python -m pytest  (from this directory)
"""

import os
import re
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).parent
TIMEOUT = 2 * 60 * 60  # seconds per day (generous, for AOC_SLOW runs)

DAYS = sorted(
    (p for p in ROOT.glob('day*') if p.is_dir()),
    key=lambda p: int(re.sub(r'\D', '', p.name)))


# Days known to fail for reasons in the solver itself (left untouched on purpose).
# strict=True: if one starts passing, the test fails so the entry gets removed.
KNOWN_FAILURES = {
    'day5': 'part 1 calls solve1(input) - the builtin - instead of solve1(getinput())',
    'day8': 'part 2 OCR via tesseract; tesseract 5 reads the leading Z as 2',
    'day19': 'part 2 unfinished: asserts on solve2, which is never defined',
}


# Days too slow to run by default (see TESTING.md). Set AOC_SLOW=1 to include them.
SLOW = {
    'day11': '>45 min (never seen to finish)',
}
RUN_SLOW = bool(os.environ.get('AOC_SLOW'))


def _param(day):
    reason = KNOWN_FAILURES.get(day.name)
    marks = [pytest.mark.xfail(reason=reason, strict=True)] if reason else []
    if day.name in SLOW and not RUN_SLOW:
        marks.append(pytest.mark.skip(reason=f'slow ({SLOW[day.name]}); set AOC_SLOW=1 to run'))
    return pytest.param(day, id=day.name, marks=marks)


@pytest.mark.parametrize('day', [_param(d) for d in DAYS])
def test_solver(day):
    solver = day / f'{day.name}.solver.py'
    if not solver.exists():
        pytest.skip(f'no solver for {day.name}')

    result = subprocess.run(
        [sys.executable, solver.name], cwd=day,
        capture_output=True, text=True, timeout=TIMEOUT)

    assert result.returncode == 0, (
        f'{solver.name} exited {result.returncode}\n'
        f'--- stdout ---\n{result.stdout}\n--- stderr ---\n{result.stderr}')
