// Day 0 viz: the dial. Replays the interpreter's tap trace (writes to $_, $n,
// $d, $p1, $p2): the needle sweeps each turn click by click, the ring warms up
// where turns end, and 0 flashes whenever it's hit.

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  parent?.append(e);
  return e;
};

export default {
  watch: ['_', 'n', 'd', 'p1', 'p2'],

  play(root, trace, { speed, onPos, onLine }) {
    // ---- trace -> steps --------------------------------------------------
    const steps = [];
    let st = null, d = 50, p1 = 0, p2 = 0;
    for (const [name, v, line] of trace) {
      if (name === '_') {
        if (st) steps.push(st);
        st = { instr: String(v ?? '').trim(), s: d, n: 0, d, p1, p2s: p2, p2, lines: [] };
        continue;
      }
      if (!st) continue;
      st.lines.push(line);
      if (name === 'n') st.n = Number(v);
      if (name === 'd') st.d = d = Number(v);
      if (name === 'p1') st.p1 = p1 = Number(v);
      if (name === 'p2') st.p2 = p2 = Number(v);
    }
    if (st && st.instr) steps.push(st);

    // ---- drawing ---------------------------------------------------------
    const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
    const W = 420, C = W / 2, R = 150;
    const svg = el('svg', { viewBox: `0 0 ${W} ${W}`, width: '100%', style: `max-width:${W}px;display:block` }, root);
    el('circle', { cx: C, cy: C, r: R + 26, fill: 'none', stroke: css('--line'), 'stroke-width': 1 }, svg);
    el('circle', { cx: C, cy: C, r: R - 24, fill: css('--bg-2'), stroke: css('--line') }, svg);

    const ticks = [];
    const heat = new Array(100).fill(0);
    for (let k = 0; k < 100; k++) {
      const a = (k / 100) * 2 * Math.PI;
      const sx = Math.sin(a), sy = -Math.cos(a);
      const len = k % 10 === 0 ? 16 : 9;
      ticks.push(el('line', {
        x1: C + sx * (R - len), y1: C + sy * (R - len), x2: C + sx * R, y2: C + sy * R,
        stroke: css('--muted'), 'stroke-width': k % 10 === 0 ? 2.5 : 1.5, 'stroke-linecap': 'round',
      }, svg));
      if (k % 10 === 0) {
        const t = el('text', {
          x: C + sx * (R + 14), y: C + sy * (R + 14) + 4, 'text-anchor': 'middle',
          'font-size': 11, 'font-family': 'JetBrains Mono, monospace', fill: k === 0 ? css('--accent') : css('--muted'),
        }, svg);
        t.textContent = k;
      }
    }
    const needle = el('g', {}, svg);
    el('line', { x1: C, y1: C + 16, x2: C, y2: C - R + 20, stroke: css('--accent'), 'stroke-width': 3, 'stroke-linecap': 'round' }, needle);
    el('circle', { cx: C, cy: C, r: 7, fill: css('--accent') }, needle);
    const flash = el('circle', { cx: C, cy: C - R + 4, r: 10, fill: css('--accent'), opacity: 0 }, svg);

    const text = (y, size, fill, weight = 400) =>
      el('text', { x: C, y, 'text-anchor': 'middle', 'font-size': size, 'font-family': 'JetBrains Mono, monospace', fill, 'font-weight': weight }, svg);
    const tInstr = text(C - 36, 15, css('--muted'));
    const tPos = text(C + 52, 30, css('--text'), 600);
    const tP1 = text(C + 78, 12, css('--accent-2'));
    const tP2 = text(C + 96, 12, css('--accent'));

    const warm = (k, amount) => {
      heat[k] += amount;
      const max = Math.max(...heat);
      ticks[k].setAttribute('stroke', css('--accent-2'));
      ticks[k].setAttribute('stroke-opacity', 0.35 + 0.65 * heat[k] / max);
    };

    // ---- playback ------------------------------------------------------
    let p = 0, applied = 0, playing = true, last = performance.now(), raf = 0, flashT = 0, lastLine = 0;

    // Zeros hit so far by step s at fraction f (stops at the step's true total).
    const zeros = (s, f) => {
      const a = s.s, b = s.s + s.n * f;
      const c = s.n >= 0 ? Math.floor(b / 100) - Math.floor(a / 100)
                         : Math.floor((a - 1) / 100) - Math.ceil(b / 100) + 1;
      return Math.min(s.p2s + Math.max(0, c), s.p2);
    };

    const render = () => {
      const i = Math.min(Math.floor(p), steps.length - 1);
      const s = steps[i];
      if (!s) return;
      const smooth = speed() <= 150;
      const f = p >= steps.length ? 1 : smooth ? p - Math.floor(p) : 1;
      const ease = f < 1 ? f * f * (3 - 2 * f) : 1;
      const pos = s.s + s.n * ease;
      needle.setAttribute('transform', `rotate(${pos * 3.6} ${C} ${C})`);
      tInstr.textContent = s.instr;
      tPos.textContent = String(((Math.round(pos) % 100) + 100) % 100).padStart(2, '0');
      tP1.textContent = `ended on 0: ${s.p1}`;
      tP2.textContent = `clicked past 0: ${zeros(s, ease)}`;
      onPos(Math.min(Math.floor(p) + 1, steps.length), steps.length);
      if (s.lines.length) {
        const line = s.lines[Math.min(s.lines.length - 1, Math.floor(f * s.lines.length))];
        if (line !== lastLine) { onLine(line); lastLine = line; }
      }
    };

    const frame = now => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (playing && p < steps.length) {
        p = Math.min(steps.length, p + dt * speed());
        while (applied < Math.floor(p)) {
          const s = steps[applied++];
          warm(s.d, 1);
          if (s.d === 0 || s.p2 > s.p2s) flashT = 1;
        }
      }
      flashT = Math.max(0, flashT - dt * 3);
      flash.setAttribute('opacity', flashT * 0.8);
      render();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return {
      stop: () => cancelAnimationFrame(raf),
      toggle: () => {
        if (p >= steps.length) { p = 0; applied = 0; heat.fill(0); ticks.forEach(t => { t.setAttribute('stroke', css('--muted')); t.removeAttribute('stroke-opacity'); }); playing = true; }
        else playing = !playing;
        return playing;
      },
    };
  },
};
