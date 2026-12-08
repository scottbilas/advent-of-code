#!/usr/bin/env python3
"""Runs every year's solvers and records how each puzzle part did, then redraws the results grid in README.md and
results.svg.

    python update_results.py [YEAR ...]   # default: every year; then redraws the grid
    python update_results.py --readme     # just redraw the grids from the results files

Writes <year>/results.json, one entry per day of the event:

    {"day": 1, "lang": "py", "ms": 12, "parts": ["correct", "correct"]}

- parts: per puzzle part: correct, false (wrong answer), fail (crash, not run, or a wrong answer where
  that can't be told apart without parsing error text: go, c#-lp) or missing (not solved). Events
  have 25 days through 2024 and 12 from 2025; the last has one part.
- lang: py, py-nb (Jupyter), c#, c#-lp (LINQPad), go, ts, jl, pl (Perl).
- ms: wall time of the day's run, including the runtime's startup; for go and c#, the test durations; for pl,
  native perl's run only. null if nothing came out correct.
- note: optional, e.g. why a day wasn't run.

Perl days (2026 on) also run through the year's own JS Perl interpreter, which must print the same answers or
the part counts as a fail; that run is only a check and isn't timed.

Every year folder needs an entry in YEARS: an uncovered one stops the run.

Slow days run only with AOC_SLOW=1, and a year whose toolchain isn't available (e.g. lprun, which is
Windows only) is skipped; either way, the previous results are kept.
"""

import hashlib
import html
import importlib.util
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET
from collections import namedtuple
from pathlib import Path

ROOT = Path(__file__).parent
SLOW = {2016: {11: '>45 min'}, 2022: {16: '~85 s', 19: '>15 min'}, 2023: {16: '>15 min'}}
RUN_SLOW = bool(os.environ.get('AOC_SLOW'))
_skip = set()  # days the current year shouldn't run (slow)
NOTEBOOK_TIMEOUT = 600  # seconds per cell
DOTNET_ENV = {**os.environ, 'DOTNET_ROLL_FORWARD': 'Major', 'DOTNET_NOLOGO': '1'}


def day_count(year):
    return 12 if year >= 2025 else 25


def part_count(year, day):
    return 1 if day == day_count(year) else 2


def answers(path):
    path = Path(path)
    return re.findall(r'Your puzzle answer was\s+`?([^`\s]+?)`?\.', path.read_text()) if path.exists() else []


def entry(year, day, lang=None, ms=None, parts=(), note=None):
    parts = list(parts)[:part_count(year, day)]
    parts += ['missing'] * (part_count(year, day) - len(parts))
    timed = ms is not None and 'correct' in parts
    e = {'day': day, 'lang': lang, 'ms': round(ms) if timed else None, 'parts': parts}
    if note:
        e['note'] = note
    return e


def unrecorded(year, day, recorded, parts):
    """Note for parts that ran but have no recorded answer to check against."""
    missing = [str(i + 1) for i in range(recorded, part_count(year, day)) if parts[i] == 'missing']
    return f'no recorded answer for part {" & ".join(missing)}' if missing else None


def run(cmd, cwd, env=None, timeout=2 * 60 * 60):
    """Run a command; a hang counts as a crash (exit code None) rather than stopping everything."""
    start = time.perf_counter()
    try:
        # explicit: Windows' default code page would garble the √/× that node and julia print
        result = subprocess.run(cmd, cwd=cwd, env=env, capture_output=True, encoding='utf-8', errors='replace', timeout=timeout)
    except subprocess.TimeoutExpired as x:
        out = lambda b: b.decode(errors='replace') if isinstance(b, bytes) else (b or '')
        result = subprocess.CompletedProcess(cmd, None, out(x.stdout))
    return result, (time.perf_counter() - start) * 1000


def lines(text):
    return [l.strip() for l in text.splitlines() if l.strip()]


def python_days(year):
    for day in range(1, day_count(year) + 1):
        if day in _skip:
            continue
        folder = ROOT / str(year) / 'aoc' / f'day{day}'
        solver = folder / f'day{day}.solver.py'
        if not solver.exists():
            yield entry(year, day)
            continue
        expected = answers(folder / f'day{day}.results.txt')
        result, ms = run([sys.executable, solver.name], folder)
        output = set(lines(result.stdout))
        wrong = 'false' if result.returncode == 0 else 'fail'
        parts = ['missing' if i >= len(expected) else 'correct' if expected[i] in output else wrong
                 for i in range(part_count(year, day))]
        yield entry(year, day, 'py', ms, parts, unrecorded(year, day, len(expected), parts))


def notebook_days(year):
    import nbformat
    from nbclient import NotebookClient
    from nbclient.exceptions import CellExecutionError, CellTimeoutError, DeadKernelError

    aoc = ROOT / str(year) / 'aoc'
    for day in range(1, day_count(year) + 1):
        if day in _skip:
            continue
        notebook = aoc / f'day{day}.solver.ipynb'
        expected = answers(aoc / f'day{day}.results.txt')
        if not notebook.exists() or not expected:
            yield entry(year, day, 'py-nb' if notebook.exists() else None,
                        note='in progress' if notebook.exists() else None)
            continue
        nb = nbformat.read(notebook, as_version=4)
        for cell in nb.cells:
            if cell.cell_type == 'code':  # saved outputs would survive on cells that never run
                cell.execution_count, cell.outputs = None, []
                cell.metadata.pop('execution', None)
        aborted = None
        start = time.perf_counter()
        try:
            NotebookClient(nb, timeout=NOTEBOOK_TIMEOUT, kernel_name='python3', resources={'metadata': {'path': str(aoc)}}).execute(
                stderr=subprocess.DEVNULL)  # the kernel's startup warnings
        except CellExecutionError:
            pass
        except CellTimeoutError:
            aborted = 'timed out'
        except DeadKernelError:
            aborted = 'kernel died'
        ms = (time.perf_counter() - start) * 1000

        # each part is checked by a checkN(...) cell (utils.py asserts); execution stops at the first
        # failing cell
        cells = [c for c in nb.cells if c.cell_type == 'code']
        error = next((i for i, c in enumerate(cells) if any(o.get('output_type') == 'error' for o in c.get('outputs', []))), None)
        parts, notes = [], [aborted]
        if aborted and error is None:
            # a timeout or dead kernel leaves no error output; blame the first cell that didn't finish
            # (nbclient skips empty cells)
            error = next((i for i, c in enumerate(cells)
                          if c.source.strip() and 'shell.execute_reply' not in c.metadata.get('execution', {})), 0)
        for part in range(1, part_count(year, day) + 1):
            check = next((i for i, c in enumerate(cells) if re.search(rf'^\s*check{part}\(', c.source, re.M)), None)
            if part > len(expected) or check is None:
                parts.append('missing')
                if check is None and part <= len(expected):
                    notes.append(f'part {part} has no check{part}() call')
            elif (error is None or check < error) and cells[check].get('execution_count') is not None:
                parts.append('correct')
            elif check == error and any(o.get('ename') == 'AssertionError' for o in cells[check].outputs):
                parts.append('false')
            else:
                parts.append('fail')
        notes.append(unrecorded(year, day, len(expected), parts))
        yield entry(year, day, 'py-nb', ms, parts, '; '.join(n for n in notes if n) or None)


def check_line_days(year, lang, solver_path, command, cwd):
    """ts/jl: solvers print '√ Day 1.2 Problem (12ms)' or '×' per check (one-part days: 'Day 25 Problem')."""
    for day in range(1, day_count(year) + 1):
        if day in _skip:
            continue
        solver = solver_path(day)
        if not solver.exists():
            yield entry(year, day)
            continue
        expected = answers(solver.with_name(f'day{day}.results.{"txt" if lang == "ts" else "md"}'))
        if lang == 'jl' and not expected:
            yield entry(year, day, lang, note='in progress')
            continue
        result, ms = run(command(solver), cwd)
        checks = dict((m[2], m[1] == '√') for l in lines(result.stdout) if (m := re.match(r'^([√×]) (.*?) \(', l)))
        parts = []
        for part in range(1, part_count(year, day) + 1):
            names = [f'Day {day}.{part} Problem'] + ([f'Day {day} Problem'] if part == 1 else [])
            found = next((checks[n] for n in names if n in checks), None)
            if found is not None:
                parts.append('correct' if found else 'false')
            else:
                parts.append('fail' if result.returncode != 0 and part <= len(expected) else 'missing')
        yield entry(year, day, lang, ms, parts, unrecorded(year, day, len(expected), parts))


def go_days(year):
    folder = ROOT / str(year)
    result, _ = run(['go', 'test', '-count=1', '-p=1', '-json', './aoc/...'], folder)  # one day at a time, for timing
    tests, ms = {}, {}  # (day, part) -> {test: passed, or None if it never finished}; (day, part) -> ms
    for line in result.stdout.splitlines():
        try:
            ev = json.loads(line)
        except ValueError:
            continue
        d = re.search(r'/aoc/day(\d+)$', ev.get('Package', ''))
        p = re.match(r'^Test_Part(\d)', ev.get('Test') or '')
        if not d or not p or '/' in ev['Test']:
            continue
        key = int(d[1]), int(p[1])
        t = tests.setdefault(key, {})
        if ev['Action'] in ('pass', 'fail'):
            t[ev['Test']] = ev['Action'] == 'pass'
            ms[key] = ms.get(key, 0.0) + ev['Elapsed'] * 1000
        else:
            t.setdefault(ev['Test'], None)
    for day in range(1, day_count(year) + 1):
        # a build failure or a panic in an earlier part leaves a part with no test events, so whether
        # it's solved comes from the source
        source = ''.join(f.read_text() for f in (folder / 'aoc' / f'day{day}').glob('*_test.go'))
        parts = []
        for p in range(1, part_count(year, day) + 1):
            t = tests.get((day, p))
            parts.append('missing' if not re.search(rf'^func Test_Part{p}', source, re.M) else
                         'correct' if t and all(t.values()) else 'fail')
        solved = any(p != 'missing' for p in parts)
        yield entry(year, day, 'go' if solved else None, sum(v for (d, _), v in ms.items() if d == day) if solved else None, parts)


def csharp_days(year, project):
    """C# day fixtures (class DayN): Part1/Part2 tests count for that part, Problem/Main for both."""
    with tempfile.TemporaryDirectory() as tmp:
        result, _ = run(['dotnet', 'test', project, '--logger', 'trx;LogFileName=r.trx', '--results-directory', tmp,
                         '--', 'NUnit.NumberOfTestWorkers=0'],  # one test at a time, for timing
                        ROOT / str(year), DOTNET_ENV)
        trx = Path(tmp) / 'r.trx'
        if not trx.exists():  # rather than keep the previous results as if they still held
            raise RuntimeError(f'{year}: dotnet test {project} wrote no results\n{result.stdout[-2000:]}{result.stderr[-2000:]}')
        ns = {'t': 'http://microsoft.com/schemas/VisualStudio/TeamTest/2010'}
        tree = ET.parse(trx).getroot()
    classes = {u.get('id'): u.find('t:TestMethod', ns).get('className') for u in tree.iterfind('.//t:UnitTest', ns)}
    days = {}  # day -> {part: [statuses]}, [ms], {part: not-run notes}
    for r in tree.iterfind('.//t:UnitTestResult', ns):
        day = re.findall(r'\bDay(\d+)\b', classes[r.get('testId')])
        name = r.get('testName')
        if not day or 'Sample' in name:
            continue
        m = re.search(r'Part(\d)', name)
        covers = [int(m[1])] if m else [1, 2] if name in ('Problem', 'Main') else []
        if not covers:
            continue
        d = days.setdefault(int(day[-1]), ({}, [0.0], {}))
        outcome = r.get('outcome')
        if outcome == 'NotExecuted':  # [Ignore]d
            reason = r.findtext('.//t:Message', default='', namespaces=ns).strip()
            for p in covers:
                d[2].setdefault(p, []).append(f'{name} not run ({reason})' if reason else f'{name} not run')
            continue
        h, mnt, s = r.get('duration', '0:0:0').split(':')
        d[1][0] += (int(h) * 3600 + int(mnt) * 60 + float(s)) * 1000
        # NUnit records an unexpected exception as 'Type : message'; its own asserts have no prefix
        message = r.findtext('.//t:Message', default='', namespaces=ns)
        thrown = re.match(r'([A-Za-z_]\w*\.)+\w+ : ', message)
        status = ('correct' if outcome == 'Passed' else
                  'false' if outcome == 'Failed' and (not thrown or thrown[0].startswith('Shouldly.ShouldAssertException')) else 'fail')
        for p in covers:
            d[0].setdefault(p, []).append(status)
    for day, (parts, ms, not_run) in sorted(days.items()):
        # a part's status is the worst of the tests that ran for it; one whose tests were all
        # ignored counts as not run
        statuses, notes = [], []
        for p in range(1, part_count(year, day) + 1):
            ss = parts.get(p)
            if ss:
                statuses.append('fail' if 'fail' in ss else 'false' if 'false' in ss else 'correct')
            elif p in not_run:
                statuses.append('fail')
                notes += [n for n in not_run[p] if n not in notes]
            else:
                statuses.append('missing')
        yield entry(year, day, 'c#', ms[0], statuses, '; '.join(notes) or None)


def lprun(script):
    """(output lines, ms)"""
    result, ms = run(['lprun', '-optimize', '-recompile', script.name], script.parent)
    return lines(result.stdout), ms


def linqpad_days(year, scripts_for, results_for):
    """2017-2019: each query dumps its answers in order (2018 splits some days into -1/-2 queries)."""
    for day in range(1, day_count(year) + 1):
        if day in _skip:
            continue
        scripts = scripts_for(day)
        if scripts is None:
            continue  # solved some other way
        if not scripts:
            yield entry(year, day)
            continue
        parts = ['missing'] * part_count(year, day)
        total, recorded = 0.0, 0
        for script in scripts:
            expected = answers(results_for(script))
            first = int(m[1]) if (m := re.search(r'-(\d)\.linq$', script.name)) else 1
            output, ms = lprun(script)
            for i, answer in enumerate(expected):  # answers come out in part order
                if first - 1 + i < len(parts):
                    parts[first - 1 + i] = 'correct' if i < len(output) and output[i] == answer else 'fail'
            total += ms
            recorded += len(expected)
        yield entry(year, day, 'c#-lp', total, parts, unrecorded(year, day, recorded, parts))


def linqpad_2025_days(year):
    """2025: lib.linq's Check() dumps its name ('Problem 1') and throws on a mismatch."""
    aoc = ROOT / str(year) / 'aoc'
    for day in range(1, day_count(year) + 1):
        if day in _skip:
            continue
        solver = aoc / f'day{day}.solver.linq'
        if not solver.exists():
            yield entry(year, day)
            continue
        output, ms = lprun(solver)
        text = solver.read_text()
        parts = ['correct' if f'Problem {part}' in output else 'missing' if f'"Problem {part}"' not in text else 'fail'
                 for part in range(1, part_count(year, day) + 1)]
        yield entry(year, day, 'c#-lp', ms, parts)


def linq_2017_2019(year):
    # the queries reference libaoc's built DLLs
    result, _ = run(['dotnet', 'build', 'libaoc'], ROOT / str(year), DOTNET_ENV)
    if result.returncode != 0:
        raise RuntimeError(f'{year}: building libaoc failed\n{result.stdout[-2000:]}')

    def scripts(day):
        folder = ROOT / str(year) / 'aoc' / f'day{day}'
        if not folder.exists():
            return []
        script = folder / f'day{day}.solver.linq'
        return [script] if script.exists() else None
    return linqpad_days(year, scripts, lambda s: s.with_name(s.name.replace('.solver.linq', '.results.txt')))


def linq_2018():
    def scripts(day):
        if day == 12:
            return None  # "didn't leave this in working state" (left as it was)
        found = sorted((ROOT / '2018' / 'aoc' / f'day{day:02}').glob('day*.linq'))
        return found or None
    return linqpad_days(2018, scripts, lambda s: s.with_suffix('.txt'))


def perl_days(year):
    """Answers come from the promoted checks (tests/dayN.checks.txt, the `input` block). Runs use the year's own
    tools/aoclib.py, the same helpers as its test.py."""
    spec = importlib.util.spec_from_file_location(f'aoclib_{year}', ROOT / str(year) / 'tools' / 'aoclib.py')
    aoclib = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(aoclib)
    for day in range(1, day_count(year) + 1):
        solver = aoclib.solver(day)
        if not solver.exists():
            yield entry(year, day)
            continue
        checks = aoclib.committed_checks(day)
        block = next((b for b in aoclib.parse_checks(checks, day) if b.name == 'input'), None) if checks.exists() else None
        if not block or not block.answers:
            yield entry(year, day, 'pl', note='in progress')
            continue
        inp = aoclib.input_file(block)
        native, js = aoclib.native(solver, inp), aoclib.js(solver, inp)
        aoclib.cleanup([block])
        parts, notes = [], []
        for p in range(1, part_count(year, day) + 1):
            want, have = block.answers.get(p), native.answers.get(p)
            if want is None:
                parts.append('missing')
            elif native.exit:
                parts.append('fail')
            elif have != want:
                parts.append('false')
            elif js.exit or js.answers.get(p) != have:
                parts.append('fail')
                if not js.exit:
                    notes.append(f'part {p}: JS runtime printed {js.answers.get(p, "nothing")}')
            else:
                parts.append('correct')
        if js.exit and 'fail' in parts and not native.exit:
            # cli.js prefixes its error with the script's path, which differs per machine
            last = js.err.strip().splitlines()[-1] if js.err.strip() else f'exit {js.exit}'
            notes.insert(0, f'JS runtime crashed: {last.split(": ", 1)[-1]}')
        notes += [unrecorded(year, day, sum(1 for p in parts if p != 'missing'), parts)] if 'missing' in parts else []
        yield entry(year, day, 'pl', native.ms, parts, '; '.join(n for n in notes if n) or None)


YEARS = {
    2016: [('', lambda: python_days(2016))],
    2017: [('lprun', lambda: linq_2017_2019(2017))],
    2018: [('lprun', linq_2018), ('dotnet', lambda: csharp_days(2018, 'aoc'))],
    2019: [('lprun', lambda: linq_2017_2019(2019)), ('dotnet', lambda: csharp_days(2019, 'aoc'))],
    2020: [('go', lambda: go_days(2020))],
    2021: [('jupyter', lambda: notebook_days(2021))],
    2022: [('node', lambda: check_line_days(
        2022, 'ts', lambda d: ROOT / '2022' / 'aoc' / f'day{d}.solver.ts',
        lambda s: ['node', '--nolazy', '-r', 'ts-node/register', f'aoc/{s.name}'], ROOT / '2022'))],
    2023: [('julia', lambda: check_line_days(
        2023, 'jl', lambda d: ROOT / '2023' / 'aoc' / f'day{d}.solver.jl',
        lambda s: ['julia', '--project=.', s.name], ROOT / '2023' / 'aoc'))],
    2024: [('dotnet', lambda: csharp_days(2024, 'aoc2024.csproj'))],
    2025: [('lprun', lambda: linqpad_2025_days(2025))],
    2026: [('perl+node', lambda: perl_days(2026))],
}


def available(tool):
    if tool == 'jupyter':
        return importlib.util.find_spec('nbclient') is not None
    return all(shutil.which(t) is not None for t in tool.split('+') if t)


def load(year):
    path = ROOT / str(year) / 'results.json'
    return {e['day']: e for e in json.loads(path.read_text())} if path.exists() else {}


def save(year, by_day):
    full = [by_day.get(d) or entry(year, d) for d in range(1, day_count(year) + 1)]
    text = '[\n' + ',\n'.join('  ' + json.dumps(e, ensure_ascii=False) for e in full) + '\n]\n'
    (ROOT / str(year) / 'results.json').write_text(text, encoding='utf-8', newline='\n')


def update(year):
    global _skip
    by_day = load(year)
    slow = SLOW.get(year, {})
    _skip = set() if RUN_SLOW else set(slow)
    for tool, producer in YEARS[year]:
        if not available(tool):
            print(f'{year}: {tool} not available, keeping previous results')
            continue
        for e in producer():
            by_day[e['day']] = e
            ms = '' if e['ms'] is None else f' {e["ms"]}ms'
            print(f'{year} day {e["day"]:2}: {" ".join(e["parts"])}{ms}')
    # slow days that weren't run keep their last result, if they have one
    for day, length in slow.items():
        if not RUN_SLOW and (by_day.get(day) or {}).get('ms') is None:
            lang = next((e['lang'] for e in by_day.values() if e.get('lang')), None)
            by_day[day] = entry(year, day, lang, parts=['fail', 'fail'], note=f'slow, not run ({length}); AOC_SLOW=1 runs it')
    save(year, by_day)


BEGIN, END = '<!-- results:begin -->', '<!-- results:end -->'
TIME_STEPS = [(10, '<10ms'), (100, '<100ms'), (1000, '<1s'), (10_000, '<10s'), (60_000, '<1m'), (float('inf'), '≥1m')]
TIME_FILLS = ['#2c8c99', '#46a37a', '#9cc356', '#f1c84b', '#ef8c3a', '#d4473e']
BAD = '#cf222e'
ALL_PART1 = '#2da44e'
STAR = '#e3b341'
# no background: each theme's text and outline colours suit GitHub's page colour for it
THEMES = {'light': {'text': '#1f2328', 'muted': '#656d76', 'empty': '#848d97'},
          'dark': {'text': '#e6edf3', 'muted': '#8d96a0', 'empty': '#656d76'}}
# drawing uses these placeholders; each image picks its theme's colours with a media query, so the README
# needs no <picture> per image
THEME = {k: f'@{k}' for k in THEMES['light']}
# scoped to a class so that results.svg pasted inline doesn't restyle the host page's other SVGs
THEME_STYLE = '<style>.aoc{%s}@media (prefers-color-scheme:dark){.aoc{%s}}</style>' % tuple(
    ''.join(f'--{k}:{v};' for k, v in THEMES[n].items()) for n in ('light', 'dark'))
GRID = ROOT / 'results'
WHOLE = ROOT / 'results.svg'
REPO_URL = 'https://github.com/scottbilas/advent-of-code/blob/HEAD/'  # absolute: results.svg is embedded elsewhere
CW, CH, GAP, LEFT, TOP, MARK = 20, 24, 3, 56, 34, 10  # day width and height, gap, label widths, summary mark size
FONT = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif"


def time_fill(ms):
    return next(c for (limit, _), c in zip(TIME_STEPS, TIME_FILLS) if ms < limit)


def svg_text(x, y, s, fill, size=10, **attrs):
    extra = ''.join(f' {k.replace("_", "-")}="{v}"' for k, v in attrs.items())
    return f'<text x="{x}" y="{y}" fill="{fill}" font-size="{size}"{extra}>{s}</text>'


def bad_mark(kind, x, y, w, h):
    """A wrong answer (×) or a crash (!) in white, centred on a red box."""
    cx, cy = x + w / 2, y + h / 2
    if kind == 'false':
        return (f'<path d="M{cx - 2.5:g},{cy - 2.5:g}l5,5m0,-5l-5,5" stroke="#fff" stroke-width="1.4" '
                'stroke-linecap="round"/>')
    return (f'<path d="M{cx:g},{cy - 4:g}v5" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>'
            f'<circle cx="{cx:g}" cy="{cy + 3.8:g}" r="1" fill="#fff"/>')


def part_box(kind, x, y, w, h, ms, t):
    if kind == 'correct':
        return f'<rect x="{x:g}" y="{y:g}" width="{w:g}" height="{h:g}" rx="2" fill="{time_fill(ms)}"/>'
    if kind == 'missing':
        return (f'<rect x="{x + .5:g}" y="{y + .5:g}" width="{w - 1:g}" height="{h - 1:g}" rx="2" fill="none" '
                f'stroke="{t["empty"]}" stroke-dasharray="3 2"/>')
    return f'<rect x="{x:g}" y="{y:g}" width="{w:g}" height="{h:g}" rx="2" fill="{BAD}"/>' + bad_mark(kind, x, y, w, h)


def lang_marker(x, y, w, h, lang, t):
    """A dark notch in the day's top-right corner."""
    return (f'<path d="M{x + w - 7:g},{y:g}H{x + w - 2:g}A2,2 0 0 1 {x + w:g},{y + 2:g}V{y + 7:g}Z" '
            'fill="#000" fill-opacity=".5"/>')


def star(cx, cy, r, fill):
    points = ' '.join(f'{cx + rr * math.sin(i * math.pi / 5):.1f},{cy - rr * math.cos(i * math.pi / 5):.1f}'
                      for i, rr in zip(range(10), [r, r * .45] * 5))
    return f'<polygon points="{points}" fill="{fill}"/>'


def summary_mark(entries, x, y, w, h, t):
    """A star if every part is solved, a green bar if every part 1 is, else a faint track."""
    cx, cy = x + w / 2, y + h / 2
    if all(p == 'correct' for e in entries for p in e['parts']):
        return star(cx, cy, min(w, h) / 2 + 1, STAR)
    if all(e['parts'][0] == 'correct' for e in entries):
        return f'<rect x="{x:g}" y="{y:g}" width="{w:g}" height="{h:g}" rx="2" fill="{ALL_PART1}"/>'
    if w < h:
        return f'<rect x="{cx - 1:g}" y="{y:g}" width="2" height="{h:g}" rx="1" fill="{t["empty"]}"/>'
    return f'<rect x="{x:g}" y="{cy - 1:g}" width="{w:g}" height="2" rx="1" fill="{t["empty"]}"/>'


Piece = namedtuple('Piece', 'body w h alt href', defaults=[None])  # one cell of the grid


def svg_document(body, w, h):
    body = re.sub(r'(fill|stroke)="@(\w+)"', r'style="\1:var(--\2)"', body)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" class="aoc" width="{w:g}" height="{h:g}" viewBox="0 0 {w:g} {h:g}" '
            f'font-family="{FONT}">{THEME_STYLE}{body}</svg>\n')


def grid_image(piece):
    """Writes one piece of the grid and returns its HTML. GitHub won't follow links inside an image, so the README's
    grid is a run of linked images.

    Files are named by a hash of their content rather than by year and day: most days look like others (e.g. every
    2020 day under 10ms), so sharing files keeps it to ~70 instead of ~300, and a changed picture gets a new URL
    that no cache can serve stale. readme() clears the folder first, so unused ones go."""
    svg = svg_document(piece.body, piece.w, piece.h)
    name = hashlib.sha1(svg.encode()).hexdigest()[:10] + '.svg'
    (GRID / name).write_text(svg, encoding='utf-8', newline='\n')
    alt = html.escape(piece.alt)
    # align=top: no gap under each row for text descenders
    tag = f'<img src="{GRID.name}/{name}" alt="{alt}" title="{alt}" align="top">'
    return f'<a href="{piece.href}">{tag}</a>' if piece.href else tag


def whole_svg(rows):
    """The grid as one image with its own links and tooltips, for embedding as <object>, <iframe> or inline."""
    out, width, y = [], 0, 0
    for row in rows:
        x = 0
        for p in row:
            title = f'<title>{html.escape(p.alt)}</title>' if p.alt else ''
            cell = (f'<g transform="translate({x:g},{y:g})">{title}'
                    f'<rect width="{p.w:g}" height="{p.h:g}" fill="none" pointer-events="all"/>{p.body}</g>')
            # _top: in an <object> or <iframe>, a link would otherwise open inside the frame
            out.append(f'<a href="{REPO_URL}{p.href}" target="_top">{cell}</a>' if p.href else cell)
            x += p.w
        width, y = max(width, x), y + row[0].h
    return svg_document(''.join(out), width, y)


def solver_link(year, day):
    """The day's solver, or its folder if it has several files (2018's split days, 2020's Go packages)."""
    aoc = ROOT / str(year) / 'aoc'
    found = sorted(aoc.glob(f'day{day}.solver.*'))
    for folder in (aoc / f'day{day}', aoc / f'day{day:02}'):
        if not found and folder.is_dir():
            solvers = [f for f in folder.iterdir() if '.solver.' in f.name or f.suffix == '.linq']
            found = solvers if len(solvers) == 1 else [folder]
    return found[0].relative_to(ROOT).as_posix() if found else None


def day_image(year, day, e, lang):
    t = THEME
    note = f' - {e["note"]}' if e.get('note') else ''
    if all(p == 'missing' for p in e['parts']):
        return Piece(part_box('missing', 0, 0, CW, CH, None, t), CW + GAP, CH + GAP, f'{year} day {day}: not solved{note}')
    n = len(e['parts'])
    w = (CW - (n - 1) * 1.5) / n
    body = ''.join(part_box(p, i * (w + 1.5), 0, w, CH, e['ms'], t) for i, p in enumerate(e['parts']))
    other = e['lang'] and e['lang'] != lang
    if other:
        body += lang_marker(0, 0, CW, CH, e['lang'], t)
    alt = (f'{year} day {day}: {" | ".join(e["parts"])}' + (f', {e["ms"]} ms' if e['ms'] is not None else '') +
           (f' ({e["lang"]})' if other else '') + note)
    return Piece(body, CW + GAP, CH + GAP, alt, solver_link(year, day))


def legend_image(width):
    t = THEME
    out, y = [], 6
    out.append(svg_text(4, y + 10, 'Each day is split into part 1 | part 2, coloured by run time when correct:', t['muted']))
    x = 380
    for (_, label), fill in zip(TIME_STEPS, TIME_FILLS):
        out.append(f'<rect x="{x}" y="{y}" width="12" height="12" rx="2" fill="{fill}"/>' + svg_text(x + 16, y + 10, html.escape(label), t['text']))
        x += 22 + 6 * len(label)
    y, x = y + 20, 4
    for kind, label in (('false', 'wrong answer'), ('fail', 'crash or not run'), ('missing', 'not solved')):
        out.append(part_box(kind, x, y, 9, 13, None, t) + svg_text(x + 14, y + 10, label, t['text']))
        x += 24 + 5.5 * len(label)
    out += [part_box('correct', x + i * 7.5, y - 1, 6.5, 15, 50, t) for i in range(2)]
    out.append(lang_marker(x, y - 1, 14, 15, 'c#', t) + svg_text(x + 19, y + 10, "not the year's main language", t['text']))
    y, x = y + 20, 4
    out.append(svg_text(x, y + 10, 'Each year (left) and day (top) overall:', t['muted']))
    x += 200
    for i, label in enumerate(('every part solved', 'every part 1 solved', 'neither')):
        entries = [[{'parts': ['correct']}], [{'parts': ['correct', 'missing']}], [{'parts': ['missing']}]][i]
        out.append(summary_mark(entries, x, y, 6, 12, t) if i else summary_mark(entries, x - 1, y, 8, 12, t))
        out.append(svg_text(x + 12, y + 10, label, t['text']))
        x += 30 + 5.5 * len(label)
    return Piece(''.join(out), width, y + 18, 'Legend')


def grid_rows(years, data, langs):
    """Years down, days across; each day is split into one box per puzzle part and links to its solver. Each year
    and each day across years also gets a summary mark between its label and the grid."""
    t = THEME
    days = max(day_count(y) for y in years)
    rows = [[Piece('', LEFT, TOP, '')] + [
        Piece(svg_text(CW / 2, 12, d, t['muted'], 9.5, text_anchor='middle') +
              summary_mark([data[y][d] for y in years if d in data[y]], 2, 18, CW - 4, MARK, t),
              CW + GAP, TOP, f'Day {d}')
        for d in range(1, days + 1)]]
    for y in years:
        row = [Piece(svg_text(LEFT - MARK - 10, CH / 2 + 4, y, t['text'], 11, text_anchor='end', font_weight=600) +
                     summary_mark(list(data[y].values()), LEFT - MARK - 5, 2, MARK, CH - 4, t),
                     LEFT, CH + GAP, str(y), str(y))]
        row += [day_image(y, d, data[y][d], langs[y]) if d in data[y] else Piece('', CW + GAP, CH + GAP, '')
                for d in range(1, days + 1)]
        parts = [p for e in data[y].values() for p in e['parts']]
        row.append(Piece(svg_text(6, CH / 2 + 4, f'<tspan font-weight="700">{parts.count("correct")}</tspan>'
                                  f'<tspan fill="{t["muted"]}" font-size="9">/{len(parts)}</tspan>', t['text'], 11) +
                         svg_text(50, CH / 2 + 4, langs[y], t['muted']),
                         100, CH + GAP, f'{y}: {parts.count("correct")}/{len(parts)} parts solved, mostly {langs[y]}'))
        rows.append(row)
    rows.append([legend_image(LEFT + days * (CW + GAP) + 100)])
    return rows


def readme():
    years = sorted(int(p.parent.name) for p in ROOT.glob('20[0-9][0-9]/results.json'))
    data = {y: load(y) for y in years}
    langs = {}
    for y in years:
        ls = [e['lang'] for e in data[y].values() if e['lang']]
        langs[y] = max(set(ls), key=ls.count) if ls else ''
    shutil.rmtree(GRID, ignore_errors=True)
    GRID.mkdir()

    rows = grid_rows(years, data, langs)
    whole = whole_svg(rows)
    WHOLE.write_text(whole, encoding='utf-8', newline='\n')
    # The year sites inline the grid, so it follows their theme. A script, because they also run from file://.
    for web in ROOT.glob('2*/web'):
        (web / 'results.js').write_text(f'window.AOC_BOARD = {json.dumps(whole)};\n', encoding='utf-8', newline='\n')
    grid = '<p>\n' + '<br>\n'.join(''.join(map(grid_image, row)) for row in rows) + '\n</p>'

    block = '\n'.join([
        BEGIN, '', '## Results', '',
        grid, '',
        '- **Days** link to their solvers; hover for the details.',
        "- **Language:** each year's main one is on the right (`c#-lp` = C# in LINQPad, `py-nb` = Jupyter).",
        "- **Time:** how long the day's run took, including the runtime's startup (test durations for Go and C#; "
        "native perl only for Perl). Wrong answers in Go and LINQPad show as crashes.",
        "- **Perl** days also run in the year's own JavaScript Perl interpreter, which must give the same answers; "
        "if it doesn't, the part shows as a crash.",
        '- **Source:** `python update_results.py` runs the solvers, writes each `<year>/results.json` (with notes on '
        'failures and the exact times), and redraws the grid, here and as a single linked [results.svg](results.svg).',
        '', END])

    path = ROOT / 'README.md'
    text = path.read_text(encoding='utf-8')
    if BEGIN in text and END in text:
        text = re.sub(re.escape(BEGIN) + '.*?' + re.escape(END), lambda _: block, text, flags=re.S)
    else:
        text = text.rstrip('\n') + '\n\n' + block + '\n'
    path.write_text(text, encoding='utf-8', newline='\n')


def main(args):
    folders = {int(p.name) for p in ROOT.glob('20[0-9][0-9]') if p.is_dir()}
    asked = {int(a) for a in args if a != '--readme'}
    if uncovered := sorted((folders | asked) - set(YEARS)):
        sys.exit(f'update_results.py has no runner for {", ".join(map(str, uncovered))}: add it to YEARS')
    if '--readme' not in args:
        for year in sorted(asked) or sorted(YEARS):
            update(year)
    readme()


if __name__ == '__main__':
    main(sys.argv[1:])
