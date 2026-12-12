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
    const MAG = '#ff3df0', TICK = '#22e5ff'; // colours no bar uses
    const HEAD = 52, GUTTER = 6, STRIP_ROWS = 3, SW = 14, LEG_ROW = 16;
    const ROWS_MAX = [340, 680]; // the barcode's room, by part: part 2's one long barcode gets twice
    const LEGEND = [['unk', 'unreadable, matches any'], ['tick', 'instructions start over'], ['bad', 'printed bar is wrong'], ['halves', 'top original, bottom printed']];

    let W, dpr, cols, cs, H, heights, hollowQ, leg, legH;
    // an unreadable bar: dotted on a grey cell in part 1, an empty frame in part 2, where cells are tiny
    const unk = (x, y, w, h, hollow, col) => {
      if (hollow) {
        ctx.fillStyle = col.muted;
        ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1); ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
        return;
      }
      ctx.fillStyle = col.line; ctx.fillRect(x, y, w, h);
      if (w < 4) return;
      ctx.fillStyle = col.muted;
      const nx = Math.floor(w / 4), ny = Math.max(1, Math.floor((h - 1) / 4));
      const sx = x + (w - 4 * nx) / 2, sy = y + (h - 4 * ny) / 2;
      for (let j = 0; j < ny * 2; j++) for (let i = 0; i < nx; i++) ctx.fillRect(sx + i * 4 + (j % 2 ? 2 : 0), sy + j * 2, 2, 1.5);
    };
    // the legend wraps to as many rows as the width needs
    const layoutLegend = () => {
      ctx.font = mono(11);
      let x = 0, row = 0;
      const pos = [];
      for (const [kind, text] of LEGEND) {
        const wd = SW + 6 + ctx.measureText(text).width;
        if (x && x + wd > W) { x = 0; row++; }
        pos.push({ kind, text, x, row });
        x += wd + 16;
      }
      return { pos, rows: row + 1 };
    };
    // the cell size follows the barcode on show, so short barcodes get big bars
    const fit = (len, part) => {
      const avail = W - 2 * GUTTER;
      cs = Math.max(2, Math.min(28, Math.floor(Math.sqrt(avail * (ROWS_MAX[part] / 2) / len))));
      cols = Math.floor(avail / cs);
    };
    // the canvas is as tall as the tallest barcode of the part needs, so it never moves within a part
    const need = (len, part) => {
      fit(len, part);
      return HEAD + STRIP_ROWS * cs + 18 + Math.ceil(len / cols) * cs + 8;
    };
    const setHeight = h => {
      H = h;
      canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const resize = () => {
      dpr = devicePixelRatio || 1;
      W = Math.min(760, root.clientWidth - 32 || 760);
      const last = codes.length - 1; // part 2's barcode comes last
      leg = layoutLegend();
      legH = leg.rows * LEG_ROW + 8;
      heights = [Math.max(...codes.slice(0, last).map(c => need(c.length, 0))), need(codes[last].length, 1)].map(h => h + legH);
      setHeight(heights[steps[from].part]);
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
      const bw = cs - (cs > 4 ? 1 : 0);
      if (ch === '?') unk(x, y, bw, h, hollowQ, col);
      else { ctx.fillStyle = COLORS[ch]; ctx.fillRect(x, y, bw, h); }
      ctx.globalAlpha = 1;
    };

    const draw = () => {
      const i = Math.min(to - 1, Math.floor(p));
      const st = steps[i];
      const col = { text: css('--text'), muted: css('--muted'), line: css('--line'), a: css('--accent'), a2: css('--accent-2') };
      const partCol = st.part ? col.a2 : col.a;
      const c = codes[st.bi], { strip, bad } = attempt(st.bi, st.w);
      if (H !== heights[st.part]) setHeight(heights[st.part]);
      fit(c.length, st.part);
      hollowQ = !!st.part;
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

      // the barcode: original on top, printed copy underneath. Part 1 crosses out wrong bars; in
      // part 2 the cells are too small for that, so a wrong bar dims and its printed bar goes magenta
      const badSet = new Set(bad);
      const half = Math.max(1, Math.floor((cs - 1) / 2));
      const h1 = half + (cs > 4 ? 1 : 0), h2 = cs - half - (cs > 4 ? 2 : 0), bw = cs - (cs > 4 ? 1 : 0);
      for (let j = 0; j < c.length; j++) {
        const x = gx + (j % cols) * cs, yy = y + Math.floor(j / cols) * cs, wrong = badSet.has(j);
        bar(x, yy, c[j], h1, st.part && wrong ? 0.3 : 1, col);
        if (st.part && wrong) { ctx.fillStyle = MAG; ctx.fillRect(x, yy + h1, bw, h2); }
        else bar(x, yy + h1, strip[j % st.w], h2, wrong ? 0.25 : 0.9, col);
      }
      // a tick at the left edge of each bar where the instructions start over; skipped when
      // there would be more than a few hundred, as the ticks would just be a fence
      if (st.w > 1 && c.length / st.w <= 600) {
        // cyan with a glow, a colour none of the bars use, and a bit taller than the bar row
        ctx.fillStyle = ctx.shadowColor = TICK; ctx.shadowBlur = 8;
        const tw = cs > 6 ? 3 : 2;
        for (let j = st.w; j < c.length; j += st.w) {
          ctx.fillRect(gx + (j % cols) * cs - tw / 2, y + Math.floor(j / cols) * cs - 3, tw, cs + 5);
        }
        ctx.shadowBlur = 0;
      }
      if (!st.part) {
        // thick crosses that run a little past the cell corners
        const e = cs > 8 ? 2 : 1;
        ctx.strokeStyle = '#e5484d'; ctx.lineWidth = Math.max(2, cs / 7); ctx.lineCap = 'round';
        ctx.beginPath();
        for (const j of bad) {
          const x = gx + (j % cols) * cs, yy = y + Math.floor(j / cols) * cs;
          ctx.moveTo(x - e, yy - e); ctx.lineTo(x + cs - 1 + e, yy + cs - 1 + e);
          ctx.moveTo(x + cs - 1 + e, yy - e); ctx.lineTo(x - e, yy + cs - 1 + e);
        }
        ctx.stroke();
        ctx.lineCap = 'butt';
      }

      // the legend: only what the colours don't explain
      const legTop = H - legH + 4;
      ctx.textAlign = 'left';
      for (const { kind, text, x, row } of leg.pos) {
        const ly = legTop + row * LEG_ROW;
        ctx.globalAlpha = 1;
        if (kind === 'unk') unk(x, ly + 2, SW, 8, !!st.part, col);
        else if (kind === 'tick') {
          ctx.save(); ctx.fillStyle = ctx.shadowColor = TICK; ctx.shadowBlur = 6; ctx.fillRect(x + SW / 2 - 1.5, ly, 3, 12); ctx.restore();
        } else if (kind === 'bad' && st.part) {
          ctx.globalAlpha = 0.3; ctx.fillStyle = col.muted; ctx.fillRect(x, ly + 1, SW, 5); ctx.globalAlpha = 1;
          ctx.fillStyle = MAG; ctx.fillRect(x, ly + 6, SW, 4);
        } else if (kind === 'bad') {
          ctx.globalAlpha = 0.25; ctx.fillStyle = col.muted; ctx.fillRect(x + 1, ly + 1, SW - 2, 10); ctx.globalAlpha = 1;
          ctx.strokeStyle = '#e5484d'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath();
          ctx.moveTo(x, ly); ctx.lineTo(x + SW, ly + 12); ctx.moveTo(x + SW, ly); ctx.lineTo(x, ly + 12); ctx.stroke(); ctx.lineCap = 'butt';
        } else {
          ctx.fillStyle = col.muted; ctx.fillRect(x, ly + 1, SW, 5); ctx.globalAlpha = 0.6; ctx.fillRect(x, ly + 6, SW, 5); ctx.globalAlpha = 1;
        }
        ctx.fillStyle = col.muted; ctx.font = mono(11);
        ctx.fillText(text, x + SW + 6, ly + 10);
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
