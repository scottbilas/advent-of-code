// The site. Plain script, no server needed: everything comes from data.js
// (baked by tools/bake_site.py) and runs through runtime/perl.js.
(function () {
'use strict';

const $ = s => document.querySelector(s);
const days = window.AOC_DATA ?? [];
window.AOC_VIZ = window.AOC_VIZ ?? {};

// ---- theme --------------------------------------------------------------
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } },
                set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const themeButtons = document.querySelectorAll('.themes button');
const applyTheme = t => {
  t ? document.documentElement.setAttribute('data-theme', t) : document.documentElement.removeAttribute('data-theme');
  themeButtons.forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t));
};
applyTheme(store.get('theme') || '');
themeButtons.forEach(b => b.onclick = () => { applyTheme(b.dataset.t); store.set('theme', b.dataset.t); });
$('#puzzle').ontoggle = () => store.set('puzzle', $('#puzzle').open ? 'open' : 'closed');

// ---- state --------------------------------------------------------------
let cur = null;      // { meta, blocks, viz }
let picked = 'input';
let player = null;

const parseAnswers = out => Object.fromEntries([...out.matchAll(/^([12]):[ \t]*(.*?)[ \t\r]*$/gm)].map(m => [m[1], m[2]]));
const fmtMs = ms => ms < 1000 ? `${ms.toFixed(ms < 10 ? 1 : 0)}ms` : `${(ms / 1000).toFixed(2)}s`;

// Viz scripts register themselves in AOC_VIZ; a <script> tag works from file://.
function loadViz(day) {
  if (AOC_VIZ[day]) return Promise.resolve(AOC_VIZ[day]);
  return new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = `viz/day${day}.js`;
    s.onload = () => ok(AOC_VIZ[day]);
    s.onerror = () => fail(new Error(`viz/day${day}.js failed to load`));
    document.head.append(s);
  });
}

// Puzzle text is our own rewrite in a fixed shape ("# title", "## section",
// "- " bullets, `code`), so a tiny renderer does and the site keeps working offline.
function renderPuzzle(md) {
  const inline = s => escHtml(s).replace(/`([^`]+)`/g, '<code>$1</code>');
  const columns = [[]];   // the parts get a column of their own where there's room
  let items = [];
  const flush = () => { if (items.length) columns.at(-1).push(`<ul>${items.join('')}</ul>`); items = []; };
  for (const l of md.split('\n')) {
    if (l.startsWith('- ')) { items.push(`<li>${inline(l.slice(2))}</li>`); continue; }
    flush();
    if (l.startsWith('## Part ') && columns.length === 1) columns.push([]);
    if (l.startsWith('## ')) columns.at(-1).push(`<h2>${inline(l.slice(3))}</h2>`);
    else if (l.trim() && !l.startsWith('# ')) columns.at(-1).push(`<p>${inline(l)}</p>`);
  }
  flush();
  return columns.map(c => `<div>${c.join('\n')}</div>`).join('');
}

// tools/aoclib.py has the same.
const rot47 = s => s.replace(/[!-~]/g, c => String.fromCharCode(33 + (c.charCodeAt(0) + 14) % 94));

function init() {
  $('#board').innerHTML = window.AOC_BOARD ?? '';
  const nav = $('#days');
  const home = document.createElement('button');
  home.className = 'day-link home';
  home.innerHTML = '<span class="n">★</span><span class="t">Overview</span>';
  home.onclick = () => { location.hash = ''; };
  nav.append(home);
  for (const d of days) {
    const b = document.createElement('button');
    b.className = 'day-link';
    b.dataset.day = d.day;
    b.innerHTML = `<span class="n">${String(d.day).padStart(2, '0')}</span><span class="t"></span>`;
    b.querySelector('.t').textContent = d.title;
    b.onclick = () => { location.hash = `day${d.day}`; };
    nav.append(b);
  }
  addEventListener('hashchange', route);
  route();
}

function route() {
  const m = /^#day(\d+)$/.exec(location.hash);
  const d = days.find(x => m && x.day === +m[1]);
  if (d) show(d);
  else showOverview();
}

function showOverview() {
  clearRun();
  cur = null;
  document.querySelectorAll('.day-link').forEach(b => b.classList.toggle('on', b.classList.contains('home')));
  $('#day').hidden = true;
  $('#overview').hidden = false;
  document.title = 'AoC 2026 in Perl';
}

async function show(meta) {
  clearRun();
  document.querySelectorAll('.day-link').forEach(b => b.classList.toggle('on', +b.dataset.day === meta.day));
  $('#overview').hidden = true;
  $('#day').hidden = false;
  $('#main').scrollTop = 0;
  $('#day-title').textContent = `Day ${meta.day}: ${meta.title}`;
  document.title = `AoC 2026 · Day ${meta.day}`;

  $('#original').href = `https://adventofcode.com/${meta.year}/day/${meta.day}`;
  $('#solution').href = `https://github.com/scottbilas/advent-of-code/blob/dev/${meta.year}/aoc/day${meta.day}.solver.pl`;
  $('#puzzle').open = store.get('puzzle') !== 'closed';
  $('#puzzle-text').innerHTML = renderPuzzle(meta.puzzle);

  const blocks = parseChecks(rot47(meta.checks));
  if (!blocks.some(b => b.name === 'input')) blocks.push({ name: 'input' });
  for (const b of blocks) if (b.name === 'input') b.input = rot47(meta.input);
  cur = { meta, blocks, viz: null };
  picked = 'input';

  $('#code-name').textContent = `aoc/day${meta.day}.solver.pl`;
  $('#src').value = original();
  renderCode();

  const chips = $('#blocks');
  chips.replaceChildren();
  for (const b of blocks) {
    const c = document.createElement('button');
    c.className = 'chip'; c.setAttribute('role', 'radio');
    c.textContent = b.name;
    c.onclick = () => { picked = b.name; markChips(); runOne(); };
    chips.append(c);
  }
  markChips();
  clearRun();

  $('#viz-panel').hidden = !meta.viz;
  if (meta.viz) {
    try { cur.viz = await loadViz(meta.day); }
    catch (e) { $('#viz-panel').hidden = true; console.error(e); }
  }
  if (cur?.meta === meta) runOne();
}

function markChips() {
  document.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-checked', c.textContent === picked));
}

// ---- editor ---------------------------------------------------------------
// Edits live only in the page. A viz watches the committed solution's variable
// names, so it shows as much of an edited one as still uses them.
const original = () => cur.meta.source.replace(/\n$/, '');
const edited = () => $('#src').value !== original();
let ran = '';   // the source of the last run
const stale = () => $('#src').value !== ran;

function renderCode() {
  const src = $('#src').value;
  $('#code-stats').textContent = `${src.trimEnd().split('\n').length} lines · ${src.length + 1} bytes`;
  $('#code').innerHTML = highlightPerl(src).split('\n').map(l => `<span class="ln">${l || ' '}</span>`).join('');
  $('#reset').hidden = !edited();
}

$('#src').oninput = () => {
  renderCode();
  if (!edited()) return runOne();
  // the last run stays up, stopped: hiding the viz would make the editor jump
  player?.pause();
  $('#rt-note').textContent = 'js runtime · edited, not run yet';
};
$('#src').onkeydown = e => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); runOne(); }
  else if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); document.execCommand('insertText', false, '    '); }
};
$('#reset').onclick = () => { $('#src').value = original(); $('#src').oninput(); };

// The interpreter runs in a worker so a slow solution doesn't freeze the page. A viz's
// optional prepare(trace) runs there too, as its source text: it must be self-contained.
function workerMain() {
  onmessage = ({ data: { source, inputs, watch, prepare } }) => {
    const condense = prepare && (0, eval)(`(${prepare})`);
    postMessage(inputs.map(input => {
      let trace = [];
      const taps = watch ? { write: (name, v, line) => { if (watch.includes(name)) trace.push([name, v, line]); } } : {};
      const t = performance.now();
      let out, err;
      try { out = Perl.run(source, { input, taps }); }
      catch (e) { err = e.message; }
      const ms = performance.now() - t;
      // edited code may not have what prepare looks for
      if (condense && watch && !err) try { trace = condense(trace); } catch (e) { console.warn(e); trace = null; }
      return { out, err, ms, trace };
    }));
  };
}
const workerUrl = URL.createObjectURL(new Blob([`${Perl.source}\n(${workerMain})();`], { type: 'text/javascript' }));
let job = null;

function cancel() {
  job?.terminate(); job = null;
  $('#busy').hidden = true;
}

// Resolves to one result per block. A newer run cancels this one, which then never resolves.
function execute(blocks, record) {
  cancel();
  const viz = record ? cur.viz : null;
  const worker = job = new Worker(workerUrl);
  $('#busy').hidden = false;
  return new Promise(done => {
    worker.onmessage = e => { cancel(); done(e.data); };
    worker.onerror = e => { cancel(); done(blocks.map(() => ({ err: e.message, ms: 0 }))); };
    worker.postMessage({
      source: $('#src').value + '\n',
      inputs: blocks.map(b => b.input),
      watch: viz?.watch,
      prepare: viz?.prepare?.toString(),
    });
  });
}

function row(block, res) {
  const got = res.err ? {} : parseAnswers(res.out);
  const tr = document.createElement('tr');
  const td = (text, cls) => { const c = document.createElement('td'); c.textContent = text; if (cls) c.className = cls; tr.append(c); };
  td(block.name);
  for (const p of [1, 2]) {
    const want = block[`p${p}`], have = got[p];
    // A part with no line and no expected answer is just unwritten (or doesn't exist: the last day has one part);
    // part 1 always exists, and a blank answer is never right.
    if (have === undefined) td(want !== undefined ? `– (want ${want})` : p === 1 ? '– no answer' : '–', want !== undefined || p === 1 ? 'bad' : 'muted');
    else if (have === '') td('✗ blank', 'bad');
    else if (want === undefined) td(have);
    else if (have === want) td(`✓ ${have}`, 'ok');
    else td(`✗ ${have} ≠ ${want}`, 'bad');
  }
  td(fmtMs(res.ms), 'r muted');
  return tr;
}

function clearRun() {
  cancel();
  player?.stop(); player = null;
  $('#viz').replaceChildren();
  $('#viz-pos').textContent = '';
  $('#viz-seek').value = 0;
  $('#results tbody').replaceChildren();
  $('#output').textContent = '';
}

async function runOne() {
  const block = cur.blocks.find(b => b.name === picked);
  clearRun();
  ran = $('#src').value;
  const [res] = await execute([block], true);
  $('#results tbody').replaceChildren(row(block, res));
  const out = $('#output');
  out.classList.toggle('err', !!res.err);
  out.textContent = res.err ? `runtime error: ${res.err}` : res.out;
  $('#rt-note').textContent = edited() ? 'js runtime · edited' : 'js runtime';
  const showViz = !!cur.viz && !res.err;
  $('#viz-panel').hidden = !showViz;
  if (!showViz) return;
  try {
    if (!res.trace) throw new Error('nothing to play');
    startViz(res.trace, block);
  } catch (e) {
    console.warn(e);
    player = null;
    $('#viz').textContent = `The visualization can't follow this code. It watches ${cur.viz.watch.join(', ')}.`;
  }
}

$('#run').onclick = () => runOne();
$('#run-all').onclick = async () => {
  clearRun();
  const blocks = cur.blocks;
  const results = await execute(blocks, false);
  $('#results tbody').replaceChildren(...blocks.map((b, i) => row(b, results[i])));
  $('#output').classList.remove('err');
  $('#output').textContent = `${blocks.length} blocks run`;
};

// ---- viz ------------------------------------------------------------------
const speed = () => Math.round(10 ** ($('#viz-speed').value / 100 * 3.3));   // steps/sec, 1..2000

// A viz plays the whole run, or one part of it; "side" is both parts next to each other.
let vizPart = 'all', vizRun = null;   // vizRun: what the part buttons restart

function startViz(trace, block) {
  vizRun = { trace, block };
  player?.stop();
  const el = $('#viz');
  el.replaceChildren();
  el.classList.toggle('side', vizPart === 'side');
  const parts = vizPart === 'side' ? [1, 2] : [+vizPart || undefined];
  const at = parts.map(() => 0);   // how far each view is, 0..1
  const boxes = parts.map(() => el.appendChild(document.createElement('div')));
  let playing = true;
  const lines = [];   // each view's current source line
  // side by side, the code follows the first view that's still running; none is marked once all are done
  const highlight = () => {
    const running = at.findIndex(x => x < 1);
    const was = document.querySelector('.code .ln.hit');
    const now = running < 0 || stale() ? null : document.querySelectorAll('.code .ln')[lines[running] - 1];
    if (was !== now) { was?.classList.remove('hit'); now?.classList.add('hit'); }
  };
  const setPlaying = on => {
    playing = on;
    views.forEach(v => v.play(on));
    $('#viz-play').classList.toggle('playing', on);
    $('#viz-play').setAttribute('aria-label', on ? 'Pause' : 'Play');
  };
  const views = parts.map((part, k) => cur.viz.play(boxes[k], trace, {
    input: block.input,
    speed,
    part,
    onPos: (i, n) => {
      at[k] = n ? i / n : 1;
      if (parts.length === 1) $('#viz-pos').textContent = `${i} / ${n}`;
      else $('#viz-pos').textContent = `${Math.round(Math.min(...at) * 100)} / 100`;
      $('#viz-seek').value = Math.min(...at) * 1000;
      highlight();
    },
    onLine: line => { lines[k] = line; highlight(); },
  }));
  player = { stop: () => views.forEach(v => v.stop()), pause: () => setPlaying(false) };
  setPlaying(!stale());
  $('#viz-play').onclick = () => {
    if (Math.min(...at) >= 1) { views.forEach(v => v.seek(0)); setPlaying(true); }
    else setPlaying(!playing);
  };
  const jump = by => {
    const to = Math.max(0, Math.min(1, Math.min(...at) + by));
    views.forEach(v => v.seek(to));
  };
  $('#viz-back').onclick = () => jump(-0.05);
  $('#viz-fwd').onclick = () => jump(0.05);
  $('#viz-seek').oninput = e => {
    setPlaying(false);
    views.forEach(v => v.seek(e.target.value / 1000));
  };
}

document.querySelectorAll('.parts button').forEach(b => b.onclick = () => {
  vizPart = b.dataset.part;
  document.querySelectorAll('.parts button').forEach(x => x.setAttribute('aria-pressed', x === b));
  if (vizRun && player) startViz(vizRun.trace, vizRun.block);
});

init();
})();
