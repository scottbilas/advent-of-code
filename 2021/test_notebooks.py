"""Runs each aoc/dayN.solver.ipynb as a test. The notebooks assert their own answers (utils.check*),
so a day passes if no cell raises. Like render.ps1, days with an empty results file are skipped."""

import asyncio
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


# Fail because of the notebook itself. strict: if one starts passing, the test fails so the entry gets removed.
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
    # execute() leaves its event loop open, and pytest reports the leak when it's collected
    asyncio.run(client.async_execute())
