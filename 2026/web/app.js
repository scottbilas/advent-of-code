import { run } from '../runtime/perl.js';
import { parseChecks } from './checks.js';
import { highlight } from './highlight.js';

const $ = s => document.querySelector(s);
const root = new URL('../', import.meta.url);         // 2026/
const fetchText = async path => {
  const r = await fetch(new URL(path, root));
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.text();
};

// ---- theme --------------------------------------------------------------
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } },
                set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const applyTheme = t => t ? document.documentElement.setAttribute('data-theme', t) : document.documentElement.removeAttribute('data-theme');
applyTheme(store.get('theme'));
$('#theme').onclick = () => {
  const dark = getComputedStyle(document.documentElement).colorScheme === 'dark';
  const t = dark ? 'light' : 'dark';
  applyTheme(t); store.set('theme', t);
};

// ---- state --------------------------------------------------------------
let days = [];
let cur = null;      // { meta, source, blocks, input, viz }
let picked = 'input';
let player = null;

const parseAnswers = out => Object.fromEntries([...out.matchAll(/^([12]):\s*(.*?)\s*$/gm)].map(m => [m[1], m[2]]));
const fmtMs = ms => ms < 1000 ? `${ms.toFixed(ms < 10 ? 1 : 0)}ms` : `${(ms / 1000).toFixed(2)}s`;

async function init() {
  days = await (await fetch(new URL('days.json', import.meta.url))).json();
  const nav = $('#days');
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
  const d = days.find(x => m && x.day === +m[1]) ?? days.at(-1);
  if (d) show(d);
}

async function show(meta) {
  player?.stop(); player = null;
  document.querySelectorAll('.day-link').forEach(b => b.classList.toggle('on', +b.dataset.day === meta.day));
  $('#intro').hidden = true;
  $('#day').hidden = false;
  $('#day-title').textContent = `Day ${meta.day}: ${meta.title}`;
  $('#day-note').textContent = meta.note ?? '';

  const n = meta.day;
  const [source, checks, input, viz] = await Promise.all([
    fetchText(`aoc/day${n}.solver.pl`),
    fetchText(`tests/day${n}.checks`).catch(() => ''),
    fetchText(`aoc/day${n}.input.txt`),
    meta.viz ? import(`./viz/day${n}.js`).then(m => m.default) : null,
  ]);
  const blocks = parseChecks(checks);
  if (!blocks.some(b => b.name === 'input')) blocks.push({ name: 'input' });
  for (const b of blocks) if (b.name === 'input') b.input = input;
  cur = { meta, source, blocks, viz };
  picked = 'input';

  $('#code-name').textContent = `aoc/day${n}.solver.pl`;
  $('#code-stats').textContent = `${source.trimEnd().split('\n').length} lines · ${source.length} bytes`;
  $('#code').innerHTML = highlight(source.replace(/\n$/, '')).split('\n').map(l => `<span class="ln">${l || ' '}</span>`).join('');

  const chips = $('#blocks');
  chips.innerHTML = '';
  for (const b of blocks) {
    const c = document.createElement('button');
    c.className = 'chip'; c.setAttribute('role', 'radio');
    c.textContent = b.name;
    c.onclick = () => { picked = b.name; markChips(); runOne(); };
    chips.append(c);
  }
  markChips();
  $('#viz-panel').hidden = !viz;
  $('#results tbody').innerHTML = '';
  $('#output').textContent = '';
  runOne();
}

function markChips() {
  document.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-checked', c.textContent === picked));
}

// Run one block through the JS interpreter, recording taps for the viz.
function execute(block, record) {
  const trace = [];
  const watch = record && cur.viz ? new Set(cur.viz.watch) : null;
  const taps = watch ? { write: (name, v, line) => { if (watch.has(name)) trace.push([name, v, line]); } } : {};
  const t = performance.now();
  try {
    const out = run(cur.source, { input: block.input, taps });
    return { out, ms: performance.now() - t, trace };
  } catch (e) {
    return { err: e.message, ms: performance.now() - t, trace };
  }
}

function row(block, res) {
  const got = res.err ? {} : parseAnswers(res.out);
  const cell = p => {
    const want = block[`p${p}`], have = got[p];
    if (have === undefined) return `<td class="muted">${want !== undefined ? `– <span class="bad">(want ${want})</span>` : '–'}</td>`;
    if (want === undefined) return `<td>${have}</td>`;
    return have === want ? `<td class="ok">✓ ${have}</td>` : `<td class="bad">✗ ${have} ≠ ${want}</td>`;
  };
  const tr = document.createElement('tr');
  tr.innerHTML = `<td>${block.name}</td>${cell(1)}${cell(2)}<td class="r muted">${fmtMs(res.ms)}</td>`;
  return tr;
}

function runOne() {
  const block = cur.blocks.find(b => b.name === picked);
  const res = execute(block, true);
  $('#results tbody').replaceChildren(row(block, res));
  const out = $('#output');
  out.classList.toggle('err', !!res.err);
  out.textContent = res.err ? `runtime error: ${res.err}` : res.out;
  $('#rt-note').textContent = 'js runtime';
  if (cur.viz && !res.err) startViz(res.trace);
}

$('#run').onclick = () => runOne();
$('#run-all').onclick = () => {
  const rows = cur.blocks.map(b => row(b, execute(b, false)));
  $('#results tbody').replaceChildren(...rows);
  $('#output').classList.remove('err');
  $('#output').textContent = `${rows.length} blocks run`;
};

// ---- viz ------------------------------------------------------------------
const speed = () => Math.round(10 ** ($('#viz-speed').value / 100 * 3.3));   // steps/sec, 1..2000

function startViz(trace) {
  player?.stop();
  const el = $('#viz');
  el.innerHTML = '';
  player = cur.viz.play(el, trace, {
    speed,
    onPos: (i, n) => { $('#viz-pos').textContent = `${i} / ${n}`; },
    onLine: line => {
      document.querySelectorAll('.code .ln.hit').forEach(x => x.classList.remove('hit'));
      document.querySelectorAll('.code .ln')[line - 1]?.classList.add('hit');
    },
  });
  $('#viz-play').textContent = 'Pause';
  $('#viz-play').onclick = () => {
    const playing = player.toggle();
    $('#viz-play').textContent = playing ? 'Pause' : 'Play';
  };
}

init().catch(e => { $('#intro').textContent = `Failed to load: ${e.message}`; });
