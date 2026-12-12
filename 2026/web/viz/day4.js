// The barcode printer. Each barcode is a row of coloured bars (? is an unreadable bar). The
// printer is loaded with a list of w instructions and repeats it to reach the barcode's length.
// For each width w the solver tries, the printer's strip is shown above the barcode, and the
// printed copy is laid under every bar: a bar it gets wrong is crossed out. The first width
// with no wrong bar is the answer. Part 1 does this for every line, part 2 for the joined one.
// Watches the barcode (@c), the width tried ($w) and the running total ($sum).
(window.AOC_VIZ ??= {})[4] = {
  watch: ['@c', '$w', '$sum'],

  prepare: trace => {
    const codes = [], steps = [];
    let bi = -1, sum = 0, w = 0;
    for (const [name, v, line] of trace) {
      if (name === '@c') { codes.push(v.join('')); bi++; w = 0; }
      else if (name === '$w') { w = Number(v); steps.push({ bi, w, sum, line }); }
      else { sum = Number(v); }
    }
    // the last barcode, after the last $sum write, is part 2
    const first2 = codes.length - 1;
    steps.forEach(s => { s.part = s.bi === first2 ? 1 : 0; });
    // per barcode, only the widths up to the answer ran; a step may be thinned to keep playback short
    const MAX = 9000;
    let out = steps;
    if (steps.length > MAX) {
      const p1 = steps.filter(s => !s.part), p2 = steps.filter(s => s.part);
      const keep = (a, n) => {
        // always keep the last width of each barcode (the answer) and thin the rest
        const r = [], f = Math.max(1, Math.ceil(a.length / n));
        a.forEach((s, i) => { if (i % f === 0 || i === a.length - 1 || a[i + 1].bi !== s.bi) r.push(s); });
        return r;
      };
      out = [...keep(p1, MAX - Math.min(p2.length, 1500)), ...keep(p2, 1500)];
    }
    return { codes, steps: out, total: sum };
  },

  play(root, { codes, steps, total }, { speed, onPos, onLine, part }) {
    if (!steps.length) { root.textContent = 'nothing to show'; return { stop() {}, play() {}, seek() {} }; }
    const n1 = steps.filter(s => !s.part).length;
    const [from, to] = part === 1 ? [0, n1] : part === 2 ? [n1, steps.length] : [0, steps.length];
    const canvas = document.createElement('canvas');
    root.append(canvas);
    const ctx = canvas.getContext('2d');
    const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
    const fmt = v => v.toLocaleString('en-US');
    const mono = (px, weight = 400) => `${weight} ${px}px "JetBrains Mono", monospace`;
    const COLORS = { r: '#e5484d', o: '#f08a24', y: '#e9c321', g: '#3fa766', b: '#3b82e0', v: '#8b5cf6' };
    const HEAD = 52, GUTTER = 6, ROWS_MAX = 340, STRIP_ROWS = 3;

    let W, dpr, cols, cs;
    const H = HEAD + STRIP_ROWS * 28 + 18 + ROWS_MAX + 8;
    // the cell size follows the barcode on show, so short barcodes get big bars
    const fit = len => {
      const avail = W - 2 * GUTTER;
      cs = Math.max(2, Math.min(28, Math.floor(Math.sqrt(avail * (ROWS_MAX / 2) / len))));
      cols = Math.floor(avail / cs);
    };
    const resize = () => {
      dpr = devicePixelRatio || 1;
      W = Math.min(760, root.clientWidth - 32 || 760);
      canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    addEventListener('resize', resize);

    // the strip for width w on a barcode: first readable colour in each column, '?' if none
    const cache = new Map();
    const attempt = (bi, w) => {
      const key = bi * 1e7 + w, hit = cache.get(key);
      if (hit) return hit;
      const c = codes[bi], strip = new Array(w).fill('?');
      for (let i = 0; i < c.length; i++) { const k = i % w; if (strip[k] === '?') strip[k] = c[i]; }
      const bad = [];
      for (let i = 0; i < c.length; i++) if (c[i] !== '?' && c[i] !== strip[i % w]) bad.push(i);
      const r = { strip, bad };
      if (cache.size > 64) cache.clear();
      cache.set(key, r);
      return r;
    };

    let p = from, done = 0, playing = true, then = performance.now(), raf = 0, lastLine = null;

    const bar = (x, y, ch, h, alpha = 1, col) => {
      ctx.globalAlpha = alpha;
      if (ch === '?') {
        ctx.fillStyle = col.line; ctx.fillRect(x, y, cs - (cs > 4 ? 1 : 0), h);
      } else {
        ctx.fillStyle = COLORS[ch]; ctx.fillRect(x, y, cs - (cs > 4 ? 1 : 0), h);
      }
      ctx.globalAlpha = 1;
    };

    const draw = () => {
      const i = Math.min(to - 1, Math.floor(p));
      const st = steps[i];
      const col = { text: css('--text'), muted: css('--muted'), line: css('--line'), a: css('--accent'), a2: css('--accent-2') };
      const partCol = st.part ? col.a2 : col.a;
      const c = codes[st.bi], { strip, bad } = attempt(st.bi, st.w);
      fit(c.length);
      const gx = GUTTER;
      ctx.clearRect(0, 0, W, H);

      // header
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left'; ctx.font = mono(18, 600); ctx.fillStyle = partCol;
      const nowTotal = st.part ? total : st.sum;
      ctx.fillText(st.part ? `instructions ${fmt(st.w)}` : `total ${fmt(nowTotal)}`, 0, 24);
      ctx.font = mono(12); ctx.fillStyle = col.muted;
      ctx.fillText(st.part
        ? `part 2 · one long barcode of ${fmt(c.length)} bars · part 1 total ${fmt(total)}`.replace(/ · part 1 total.*/, '')
        : `part 1 · barcode ${st.bi + 1} of ${codes.length - 1} · ${fmt(c.length)} bars`, 0, 44);
      ctx.textAlign = 'right';
      ctx.fillText(st.part ? '' : `trying ${fmt(st.w)} instruction${st.w > 1 ? 's' : ''}`, W, 24);
      ctx.fillStyle = bad.length ? '#e5484d' : '#3fa766';
      ctx.font = mono(12, 600);
      ctx.fillText(bad.length ? `${fmt(bad.length)} bars wrong` : 'matches', W, 44);

      // the printer's instruction strip
      let y = HEAD;
      const stripCells = Math.min(strip.length, cols * STRIP_ROWS);
      for (let k = 0; k < stripCells; k++) {
        bar(gx + (k % cols) * cs, y + Math.floor(k / cols) * cs, strip[k], cs - 1, strip[k] === '?' ? 0.5 : 1, col);
      }
      if (strip.length > stripCells) { ctx.textAlign = 'right'; ctx.font = mono(11); ctx.fillStyle = col.muted; ctx.fillText('…', W - 2, y + STRIP_ROWS * cs); }
      y += (STRIP_ROWS) * cs + 4;
      ctx.textAlign = 'left'; ctx.font = mono(11); ctx.fillStyle = col.muted;
      ctx.fillText('printer instructions, repeated ↓', gx, y + 10);
      y += 14;

      // the barcode: original on top, printed copy underneath, wrong bars crossed
      const badSet = new Set(bad);
      const half = Math.max(1, Math.floor((cs - 1) / 2));
      for (let j = 0; j < c.length; j++) {
        const x = gx + (j % cols) * cs, yy = y + Math.floor(j / cols) * cs;
        bar(x, yy, c[j], half + (cs > 4 ? 1 : 0), 1, col);
        bar(x, yy + half + (cs > 4 ? 1 : 0), strip[j % st.w], cs - half - (cs > 4 ? 2 : 0), badSet.has(j) ? 0.25 : 0.9, col);
      }
      if (bad.length <= 4000) {
        ctx.strokeStyle = '#e5484d'; ctx.lineWidth = Math.max(1, cs / 8);
        ctx.beginPath();
        for (const j of bad) {
          const x = gx + (j % cols) * cs, yy = y + Math.floor(j / cols) * cs;
          ctx.moveTo(x, yy); ctx.lineTo(x + cs - 1, yy + cs - 1);
          ctx.moveTo(x + cs - 1, yy); ctx.lineTo(x, yy + cs - 1);
        }
        ctx.stroke();
      }

      onPos(Math.floor(p) - from, to - from);
      if (st.line !== lastLine) { onLine(st.line); lastLine = st.line; }
    };

    const frame = now => {
      const dt = Math.max(0, Math.min(0.1, (now - then) / 1000));
      then = now;
      if (playing) {
        if (p < to) p = Math.min(to, p + dt * speed());
        else done += dt;
      }
      draw();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return {
      stop: () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); },
      play: on => { playing = on; },
      seek: f => { p = from + f * (to - from); done = 0; },
    };
  },
};
