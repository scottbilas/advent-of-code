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
const applyTheme = t => t ? document.documentElement.setAttribute('data-theme', t) : document.documentElement.removeAttribute('data-theme');
applyTheme(store.get('theme'));
$('#theme').onclick = () => {
  const t = getComputedStyle(document.documentElement).colorScheme === 'dark' ? 'light' : 'dark';
  applyTheme(t); store.set('theme', t);
};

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

// Puzzle text, as saved by aoc-cli. Its markdown is simple (setext headings,
// fenced code, "* " lists, `code`, *em*, links), so a tiny renderer does and the
// site keeps working offline. Drops the trailing "you're done" boilerplate.
function renderPuzzle(md) {
  md = md.replace(/\n(?:At this point, you should|Both parts of this puzzle are complete)[\s\S]*$/, '\n');
  const inline = s => {
    const codes = []; // set code spans aside so *em* can't reach into them
    return escHtml(s)
    .replace(/\\([-*_`\\[\]])/g, (_, c) => `&#${c.charCodeAt(0)};`)
    .replace(/`([^`]+)`/g, (_, c) => `\0${codes.push(c) - 1}\0`)
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) =>
      `<a href="${u.startsWith('/') ? 'https://adventofcode.com' + u : u}" target="_blank" rel="noopener">${t}</a>`)
    .replace(/\0(\d+)\0/g, (_, i) => `<code>${codes[i].replace(/\*(\S[^*\s]*)\*/g, '<em>$1</em>')}</code>`);
  };
  const out = [], lines = md.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^```/.test(l)) {
      const code = [];
      while (++i < lines.length && !/^```/.test(lines[i])) code.push(lines[i]);
      out.push(`<pre><code>${escHtml(code.join('\n'))}</code></pre>`);
    } else if (/^\\?--- .* ---$/.test(l)) {
      out.push(`<h2>${inline(l.replace(/\\?---/g, '').trim())}</h2>`);
      if (/^-{3,}\s*$/.test(lines[i + 1] ?? '')) i++;
    } else if (/^\* /.test(l)) {
      const items = [];
      for (; i < lines.length && /^\* /.test(lines[i]); i++) items.push(`<li>${inline(lines[i].slice(2))}</li>`);
      i--;
      out.push(`<ul>${items.join('')}</ul>`);
    } else if (l.trim()) {
      out.push(`<p>${inline(l)}</p>`);
    }
  }
  return out.join('\n');
}

function init() {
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
  if (!days.length) $('#intro').textContent = 'No days yet.';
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
  document.title = `AoC 2026 · Day ${meta.day}`;

  $('#puzzle').hidden = !meta.puzzle;
  $('#puzzle').open = false;
  $('#puzzle-text').innerHTML = meta.puzzle ? renderPuzzle(meta.puzzle) : '';

  const blocks = parseChecks(meta.checks ?? '');
  if (!blocks.some(b => b.name === 'input')) blocks.push({ name: 'input' });
  for (const b of blocks) if (b.name === 'input') b.input = meta.input;
  cur = { meta, blocks, viz: null };
  picked = 'input';

  const src = meta.source;
  $('#code-name').textContent = `aoc/day${meta.day}.solver.pl`;
  $('#code-stats').textContent = `${src.trimEnd().split('\n').length} lines · ${src.length} bytes`;
  $('#code').innerHTML = highlightPerl(src.replace(/\n$/, '')).split('\n').map(l => `<span class="ln">${l || ' '}</span>`).join('');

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
  $('#results tbody').replaceChildren();
  $('#output').textContent = '';

  $('#viz-panel').hidden = !meta.viz;
  if (meta.viz) {
    try { cur.viz = await loadViz(meta.day); }
    catch (e) { $('#viz-panel').hidden = true; console.error(e); }
  }
  if (cur.meta === meta) runOne();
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
    const out = Perl.run(cur.meta.source, { input: block.input, taps });
    return { out, ms: performance.now() - t, trace };
  } catch (e) {
    return { err: e.message, ms: performance.now() - t, trace };
  }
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

function runOne() {
  const block = cur.blocks.find(b => b.name === picked);
  const res = execute(block, true);
  $('#results tbody').replaceChildren(row(block, res));
  const out = $('#output');
  out.classList.toggle('err', !!res.err);
  out.textContent = res.err ? `runtime error: ${res.err}` : res.out;
  $('#rt-note').textContent = 'js runtime';
  if (cur.viz && !res.err) startViz(res.trace, block);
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

function startViz(trace, block) {
  player?.stop();
  const el = $('#viz');
  el.replaceChildren();
  player = cur.viz.play(el, trace, {
    input: block.input,
    speed,
    onPos: (i, n) => { $('#viz-pos').textContent = `${i} / ${n}`; },
    onLine: line => {
      document.querySelectorAll('.code .ln.hit').forEach(x => x.classList.remove('hit'));
      document.querySelectorAll('.code .ln')[line - 1]?.classList.add('hit');
    },
  });
  $('#viz-play').textContent = 'Pause';
  $('#viz-play').onclick = () => { $('#viz-play').textContent = player.toggle() ? 'Pause' : 'Play'; };
}

init();
})();
