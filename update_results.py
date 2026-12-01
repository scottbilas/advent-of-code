#!/usr/bin/env python3
"""Runs every year's solvers and records how each puzzle part did, then rebuilds the README grid.

    python update_results.py [YEAR ...]   # default: every year; then rebuilds README.md
    python update_results.py --readme     # just rebuild README.md from the results files

Writes <year>/results.json, one entry per day of the event:

    {"day": 1, "lang": "py", "ms": 12, "parts": ["correct", "correct"]}

- parts: per puzzle part: correct, false (wrong answer), fail (crash, no answer, or not run) or
  missing (not solved). Events have 25 days through 2024 and 12 from 2025; the last has one part.
- lang: py, py-nb (Jupyter), c#, c#-lp (LINQPad), go, ts, jl.
- ms: time spent solving, as precisely as each language allows: the solver's own check timings (ts,
  jl, 2025), test timestamps (go), test durations (c#), the checking cells (py-nb), or wall time
  (py; c#-lp minus lprun's startup). null if not run.
- note: optional, e.g. why a day wasn't run.

Slow days run only with AOC_SLOW=1, and a year whose toolchain isn't available (e.g. lprun, which is
Windows only) is skipped; either way, the previous results are kept.
"""

import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET
from datetime import datetime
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
    # a time only means something if a part produced an answer
    timed = ms is not None and any(p in ('correct', 'false') for p in parts)
    e = {'day': day, 'lang': lang, 'ms': round(ms) if timed else None, 'parts': parts}
    if note:
        e['note'] = note
    return e


def ordered_statuses(expected, output, assertion):
    """For output that should hold each part's answer in order: correct where it matches; the first
    mismatch is false if something else was output or a check failed, else fail; later ones fail.
    Parts without a recorded answer are missing."""
    statuses, blamed = [], False
    for i, answer in enumerate(expected):
        if i < len(output) and output[i] == answer:
            statuses.append('correct')
        elif not blamed and (i < len(output) or assertion):
            statuses.append('false')
            blamed = True
        else:
            statuses.append('fail')
            blamed = True
    return statuses


def unrecorded(year, day, recorded, parts):
    """Note for parts that ran but have no recorded answer to check against."""
    missing = [str(i + 1) for i in range(recorded, part_count(year, day)) if parts[i] == 'missing']
    return f'no recorded answer for part {" & ".join(missing)}' if missing else None


def run(cmd, cwd, env=None, timeout=2 * 60 * 60):
    """Run a command; a hang counts as a crash (exit code None) rather than stopping everything."""
    start = time.perf_counter()
    try:
        result = subprocess.run(cmd, cwd=cwd, env=env, capture_output=True, text=True, timeout=timeout)
    except subprocess.TimeoutExpired as x:
        out = lambda b: b.decode(errors='replace') if isinstance(b, bytes) else (b or '')
        result = subprocess.CompletedProcess(cmd, None, out(x.stdout), out(x.stderr) + '\ntimed out')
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
        parts, blamed = [], False
        for i in range(part_count(year, day)):
            if i >= len(expected):
                parts.append('missing')
            elif expected[i] in output:
                parts.append('correct')
            else:
                parts.append('false' if not blamed and ('AssertionError' in result.stderr or result.returncode == 0) else 'fail')
                blamed = True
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
        try:
            NotebookClient(nb, timeout=NOTEBOOK_TIMEOUT, kernel_name='python3', resources={'metadata': {'path': str(aoc)}}).execute(
                stderr=subprocess.DEVNULL)  # the kernel's startup warnings
        except CellExecutionError:
            pass
        except CellTimeoutError:
            aborted = 'timed out'
        except DeadKernelError:
            aborted = 'kernel died'

        # each part is checked by a checkN(...) cell (utils.py asserts); execution stops at the first
        # failing cell. time = the checking cells' run times
        cells = [c for c in nb.cells if c.cell_type == 'code']
        error = next((i for i, c in enumerate(cells) if any(o.get('output_type') == 'error' for o in c.get('outputs', []))), None)
        parts, ms, notes = [], 0.0, [aborted]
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
            elif check == error:
                ename = next((o for o in cells[check].outputs if o.get('output_type') == 'error'), {}).get('ename')
                parts.append('false' if ename == 'AssertionError' else 'fail')
            else:
                parts.append('fail')
            if check is not None and (error is None or check <= error):
                timing = cells[check].metadata.get('execution', {})
                start, end = timing.get('iopub.execute_input'), timing.get('shell.execute_reply')
                if start and end:
                    ms += (datetime.fromisoformat(end.replace('Z', '+00:00')) -
                           datetime.fromisoformat(start.replace('Z', '+00:00'))).total_seconds() * 1000
        notes.append(unrecorded(year, day, len(expected), parts))
        yield entry(year, day, 'py-nb', ms, parts, '; '.join(n for n in notes if n) or None)


def check_line_days(year, lang, solver_path, command, cwd, time_re):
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
        result, _ = run(command(solver), cwd)
        checks = {}
        for line in result.stdout.splitlines():
            m = re.match(r'^([√×]) (.*?) ' + time_re + r'$', line.strip())
            if m:
                checks[m[2]] = (m[1] == '√', float(m[3]) * (1000 if m.group(4) == 's' else 1))
        parts, ms = [], 0.0
        for part in range(1, part_count(year, day) + 1):
            names = [f'Day {day}.{part} Problem'] + ([f'Day {day} Problem'] if part == 1 else [])
            found = next((checks[n] for n in names if n in checks), None)
            if found:
                parts.append('correct' if found[0] else 'false')
                ms += found[1]
            else:
                parts.append('fail' if result.returncode != 0 and part <= len(expected) else 'missing')
        yield entry(year, day, lang, ms, parts, unrecorded(year, day, len(expected), parts))


def go_days(year):
    folder = ROOT / str(year)
    result, _ = run(['go', 'test', '-count=1', '-json', './aoc/...'], folder)
    tests = {}  # (day, part) -> [passed, panicked, start, ms]
    for line in result.stdout.splitlines():
        try:
            ev = json.loads(line)
        except ValueError:
            continue
        d = re.search(r'/aoc/day(\d+)$', ev.get('Package', ''))
        p = re.match(r'^Test_Part(\d)', ev.get('Test') or '')
        if not d or not p or '/' in ev['Test']:
            continue
        t = tests.setdefault((int(d[1]), int(p[1])), [True, False, None, 0.0])
        # event timestamps have ns precision; their Elapsed is rounded to 10ms
        when = datetime.fromisoformat(re.sub(r'(\.\d{6})\d*', r'\1', ev['Time']))
        if ev['Action'] == 'run':
            t[2] = when
        elif ev['Action'] == 'output' and 'panic:' in ev.get('Output', ''):
            t[1] = True
        elif ev['Action'] in ('pass', 'fail'):
            t[0] = t[0] and ev['Action'] == 'pass'
            t[3] += (when - t[2]).total_seconds() * 1000
    for day in range(1, day_count(year) + 1):
        ran = [tests.get((day, p)) for p in range(1, part_count(year, day) + 1)]
        parts = ['missing' if t is None else 'correct' if t[0] else 'fail' if t[1] else 'false' for t in ran]
        yield entry(year, day, 'go' if any(ran) else None, sum(t[3] for t in ran if t) if any(ran) else None, parts)


def csharp_days(year, project):
    """C# day fixtures (class DayN): Part1/Part2 tests count for that part, Problem/Main for both."""
    with tempfile.TemporaryDirectory() as tmp:
        run(['dotnet', 'test', project, '--logger', 'trx;LogFileName=r.trx', '--results-directory', tmp],
            ROOT / str(year), DOTNET_ENV)
        trx = Path(tmp) / 'r.trx'
        if not trx.exists():
            return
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
        message = r.findtext('.//t:Message', default='', namespaces=ns)
        status = 'correct' if outcome == 'Passed' else 'false' if 'Should' in message or 'Assert' in message else 'fail'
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


_lprun_overhead = None


def lprun(script):
    """Run a .linq query with lprun: (output lines, stderr, ms excluding lprun's own startup)."""
    global _lprun_overhead
    if _lprun_overhead is None:
        with tempfile.TemporaryDirectory() as tmp:
            trivial = Path(tmp) / 'trivial.linq'
            trivial.write_text('<Query Kind="Statements" />\n1.Dump();\n')
            _lprun_overhead = min(run(['lprun', '-optimize', '-recompile', trivial.name], tmp)[1] for _ in range(2))
    result, ms = run(['lprun', '-optimize', '-recompile', script.name], script.parent)
    return lines(result.stdout), result.stderr, max(0.0, ms - _lprun_overhead)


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
            output, stderr, ms = lprun(script)
            # lprun reports a failure on stderr or as an exception in place of the output
            failed_in_output = bool(output) and 'Exception' in output[0]
            assertion = 'Should' in stderr or (failed_in_output and 'Should' in output[0])
            if failed_in_output:
                output = []
            for i, s in enumerate(ordered_statuses(expected, output, assertion)):
                if first - 1 + i < len(parts):
                    parts[first - 1 + i] = s
            total += ms
            recorded += len(expected)
        yield entry(year, day, 'c#-lp', total, parts, unrecorded(year, day, recorded, parts))


def linqpad_2025_days(year):
    """2025: lib.linq's Check() dumps 'Result: x' and 'N.NNNms' under its name, and throws on a mismatch."""
    aoc = ROOT / str(year) / 'aoc'
    for day in range(1, day_count(year) + 1):
        if day in _skip:
            continue
        solver = aoc / f'day{day}.solver.linq'
        if not solver.exists():
            yield entry(year, day)
            continue
        output, stderr, _ = lprun(solver)
        text = solver.read_text()
        parts, ms, blamed = [], 0.0, False
        for part in range(1, part_count(year, day) + 1):
            if f'Problem {part}' in output:
                parts.append('correct')
                i = output.index(f'Problem {part}')
                times = [float(m[1]) for l in output[i + 1:i + 3] if (m := re.match(r'^([\d.]+)ms$', l))]
                ms += times[0] if times else 0
            elif f'"Problem {part}"' not in text:
                parts.append('missing')
            else:
                parts.append('false' if not blamed and 'Should' in stderr + '\n'.join(output) else 'fail')
                blamed = True
        yield entry(year, day, 'c#-lp', ms, parts)


def linq_2017_2019(year):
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


YEARS = {
    2016: [('', lambda: python_days(2016))],
    2017: [('lprun', lambda: linq_2017_2019(2017))],
    2018: [('lprun', linq_2018), ('dotnet', lambda: csharp_days(2018, 'aoc'))],
    2019: [('lprun', lambda: linq_2017_2019(2019)), ('dotnet', lambda: csharp_days(2019, 'aoc'))],
    2020: [('go', lambda: go_days(2020))],
    2021: [('jupyter', lambda: notebook_days(2021))],
    2022: [('node', lambda: check_line_days(
        2022, 'ts', lambda d: ROOT / '2022' / 'aoc' / f'day{d}.solver.ts',
        lambda s: ['node', '--nolazy', '-r', 'ts-node/register', f'aoc/{s.name}'], ROOT / '2022', r'\((\d+)(ms)\)'))],
    2023: [('julia', lambda: check_line_days(
        2023, 'jl', lambda d: ROOT / '2023' / 'aoc' / f'day{d}.solver.jl',
        lambda s: ['julia', '--project=.', s.name], ROOT / '2023' / 'aoc', r'\(([\d.]+)(m?s)\)'))],
    2024: [('dotnet', lambda: csharp_days(2024, 'aoc2024.csproj'))],
    2025: [('lprun', lambda: linqpad_2025_days(2025))],
}


def available(tool):
    if tool == 'jupyter':
        return importlib.util.find_spec('nbclient') is not None
    return not tool or shutil.which(tool) is not None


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
            print(f'{year} day {e["day"]:2}: {" ".join(e["parts"])} {e["ms"]}ms')
    # slow days that weren't run keep their last result, if they have one
    for day, length in slow.items():
        if not RUN_SLOW and (by_day.get(day) or {}).get('ms') is None:
            lang = next((e['lang'] for e in by_day.values() if e.get('lang')), None)
            by_day[day] = entry(year, day, lang, parts=['fail', 'fail'], note=f'slow, not run ({length}); AOC_SLOW=1 runs it')
    save(year, by_day)


GLYPHS = {'correct': '★', 'false': '✗', 'fail': '‼', 'missing': '·'}
BEGIN, END = '<!-- results:begin -->', '<!-- results:end -->'


def format_ms(ms):
    if ms is None:
        return None
    if ms < 1000:
        return f'{ms}ms'
    if ms < 10_000:
        return f'{ms / 1000:.1f}s'
    if ms < 60_000:
        return f'{ms // 1000}s'
    return f'{ms / 60_000:.1f}m'


def where(days):
    """[(2023, 13), (2023, 14), (2016, 2)] -> '2016 day 2, 2023 days 13–14'"""
    by_year = {}
    for year, day in days:
        by_year.setdefault(year, []).append(day)
    groups = []
    for year, ds in sorted(by_year.items()):
        runs = []
        for d in sorted(ds):
            if runs and d == runs[-1][1] + 1:
                runs[-1][1] = d
            else:
                runs.append([d, d])
        groups.append(f'{year} day{"s" if len(ds) > 1 else ""} ' + ', '.join(f'{a}–{b}' if b > a else str(a) for a, b in runs))
    return ', '.join(groups)


def readme():
    years = sorted(int(p.parent.name) for p in ROOT.glob('20[0-9][0-9]/results.json'))
    data = {y: load(y) for y in years}
    langs = {}
    for y in years:
        ls = [e['lang'] for e in data[y].values() if e['lang']]
        langs[y] = max(set(ls), key=ls.count) if ls else ''
    notes = {}  # note -> [(year, day)]

    def cell(y, e):
        glyphs = ''.join(GLYPHS[p] for p in e['parts'])
        if not e['lang']:
            return glyphs
        marker = ''
        if e.get('note'):
            notes.setdefault(e['note'], []).append((y, e['day']))
            marker = f'<sup>{list(notes).index(e["note"]) + 1}</sup>'
        detail = ' '.join(x for x in (e['lang'] if e['lang'] != langs[y] else None, format_ms(e['ms'])) if x)
        return f'{glyphs}{marker} <sub>{detail}</sub>' if detail else glyphs + marker

    rows = ['| Day | ' + ' | '.join(f'{y}<br><sub>{langs[y]}</sub>' for y in years) + ' |',
            '|--:|' + ':--|' * len(years)]
    for day in range(1, max(day_count(y) for y in years) + 1):
        rows.append(f'| {day} | ' + ' | '.join(cell(y, data[y][day]) if day in data[y] else '' for y in years) + ' |')
    totals = []
    for y in years:
        parts = [p for e in data[y].values() for p in e['parts']]
        totals.append(f'**{parts.count("correct")}**/{len(parts)}')
    rows.append('| ★ | ' + ' | '.join(totals) + ' |')

    key = ' · '.join(f'`{GLYPHS[k]}` {label}' for k, label in (
        ('correct', 'correct'), ('false', 'wrong answer'), ('fail', 'crash, no answer, or not run'), ('missing', 'not solved')))
    out = [BEGIN, '', '## Results', '', *rows, '',
           f'- **Key:** {key}. One mark per puzzle part.',
           "- **Language:** each year's main one is under the year (`c#-lp` = C# in LINQPad, `py-nb` = Jupyter); "
           'a day in another language is labelled.',
           "- **Time:** spent solving the day, as precisely as each language allows; see `update_results.py`.",
           '- **Source:** `python update_results.py` runs the solvers, writes each `<year>/results.json`, and rebuilds this section.']
    if notes:
        out += ['', '<details><summary>Notes</summary>', '']
        out += [f'{i}. **{where(days)}:** {note}' for i, (note, days) in enumerate(notes.items(), 1)]
        out += ['', '</details>']
    out += ['', END]
    block = '\n'.join(out)

    path = ROOT / 'README.md'
    text = path.read_text(encoding='utf-8')
    if BEGIN in text and END in text:
        text = re.sub(re.escape(BEGIN) + '.*?' + re.escape(END), lambda _: block, text, flags=re.S)
    else:
        text = text.rstrip('\n') + '\n\n' + block + '\n'
    path.write_text(text, encoding='utf-8', newline='\n')


def main(args):
    if '--readme' not in args:
        for year in [int(a) for a in args] or sorted(YEARS):
            update(year)
    readme()


if __name__ == '__main__':
    main(sys.argv[1:])
