"""Runs each dayN/dayN.solver.py as a test. The solvers assert their own answers, so a day passes if
its solver exits cleanly."""

import os
import re
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).parent
TIMEOUT = 2 * 60 * 60  # generous, for AOC_SLOW runs

DAYS = sorted(
    (p for p in ROOT.glob('day*') if p.is_dir()),
    key=lambda p: int(re.sub(r'\D', '', p.name)))


# Fail because of the solver itself. strict: if one starts passing, the test fails so the entry gets removed.
KNOWN_FAILURES = {
    'day19': 'part 2 unfinished: asserts on solve2, which is never defined',
}


# run only with AOC_SLOW=1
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
