"""Test harness: executes each aoc/dayN.solver.ipynb and fails if any cell raises.

The notebooks check their own sample and puzzle answers (check/check1/check2 in
utils.py assert), so a clean run means the day passes. Like render.ps1, days
with an empty results file are skipped as in-progress.

Run with: python -m pytest  (from this directory)
"""

import re
from pathlib import Path

import nbformat
import pytest
from nbclient import NotebookClient

AOC = Path(__file__).parent / 'aoc'
TIMEOUT = 600  # seconds per cell

NOTEBOOKS = sorted(
    AOC.glob('day*.solver.ipynb'),
    key=lambda p: int(re.match(r'day(\d+)', p.name).group(1)))


# Days known to fail for reasons in the notebook itself (left untouched on purpose).
# strict=True: if one starts passing, the test fails so the entry gets removed.
KNOWN_FAILURES = {
    'day19': 'work in progress: a bare "SOLUTION2:" line in a code cell is a SyntaxError, '
             'and getMarkdown is called with 2 args but utils.getMarkdown takes 1',
    'day20': 'part 2 gives 40212, expected 17965 (its part 2 sample check is commented out)',
}


def _param(notebook):
    day = notebook.name.split('.')[0]
    reason = KNOWN_FAILURES.get(day)
    marks = [pytest.mark.xfail(reason=reason, strict=True)] if reason else []
    return pytest.param(notebook, id=day, marks=marks)


@pytest.mark.parametrize('notebook', [_param(n) for n in NOTEBOOKS])
def test_notebook(notebook):
    day = notebook.name.split('.')[0]
    if not (AOC / f'{day}.results.txt').read_text().strip():
        pytest.skip(f'{day} is in progress (empty results file)')

    nb = nbformat.read(notebook, as_version=4)
    client = NotebookClient(
        nb, timeout=TIMEOUT, kernel_name='python3',
        resources={'metadata': {'path': str(AOC)}})  # notebooks load their files relative to aoc/
    client.execute()
