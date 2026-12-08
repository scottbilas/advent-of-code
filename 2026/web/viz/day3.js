// The foggy forest. The map is the forest (a tree wherever the input has a #). The
// lantern is the cell the scan is on, and the fog hides the rest. A square
// whose four corners are all trees lights up and the count goes up. Part 1 finds the
// grid-aligned squares; part 2 starts over and finds the tilted ones too.
// Watches the map (@lines), the count ($squares) and the cells tested ($r, $c). A
// found square's corners are the last three probes B, C, D, and A = B + C - D.
(window.AOC_VIZ ??= {})[3] = {
  watch: ['@lines', '$squares', '$r', '$c'],

  prepare: trace => {
    const rows = (trace.find(t => t[0] === '@lines')?.[1] ?? []).map(s => String(s).trimEnd());
    // a count that drops back is the start of part 2
    const seg = [[], []];
    let part = -1, prev = Infinity;
    trace.forEach(([name, v], i) => {
      if (name === '$squares') { if (Number(v) < prev) part++; prev = Number(v); }
      if (name !== '@lines' && part >= 0) seg[part].push(i);
    });

    // steps: batches of trace events, about 12000 per part at most
    const sq = []; // { part, at (its step), A, B, C, D } as [row, col]
    const steps = []; // { part, count, sqEnd, scan, line }
    // the scan is the first is_hash call, one per cell; its parameters share a line, unlike the loops' $r and $c
    let scan = [0, 0], scanLine, rLine;
    let lastR = 0, lastCount = 0, ring = [];
    seg.forEach((ix, part) => {
      const batch = Math.max(1, Math.ceil(ix.length / 12000));
      for (let s = 0; s < ix.length; s += batch) {
        const si = steps.length, end = Math.min(ix.length, s + batch);
        let line = 0;
        for (let j = s; j < end; j++) {
          const [name, v, ln] = trace[ix[j]];
          line = ln;
          if (name === '$r') { lastR = Number(v); rLine = ln; }
          else if (name === '$c') {
            const probe = [lastR, Number(v)];
            ring = [...ring.slice(-2), probe];
            if (rLine === ln && (scanLine ??= ln) === ln) scan = probe;
            rLine = 0;
          }
          else {
            const n = Number(v);
            if (n > lastCount) {
              const [B, Cc, D] = ring;
              const A = [B[0] + Cc[0] - D[0], B[1] + Cc[1] - D[1]];
              sq.push({ part, at: si, A, B, C: Cc, D });
            }
            lastCount = n;
          }
        }
        steps.push({ part, count: lastCount, sqEnd: sq.length, scan, line });
      }
    });
    return { rows, sq, steps };
  },

  play(root, { rows, sq, steps }, { speed, onPos, onLine, part }) {
    const R = rows.length, C = Math.max(...rows.map(s => s.length));
    if (!steps.length) { root.textContent = 'nothing to show'; return { stop() {}, play() {}, seek() {} }; }
    const part1Total = steps.filter(s => s.part === 0).at(-1).count;

    const [from, to] = part === 1 ? [0, steps.filter(s => s.part === 0).length] : part === 2 ? [steps.filter(s => s.part === 0).length, steps.length] : [0, steps.length];
    const canvas = document.createElement('canvas');
    root.append(canvas);
    const ctx = canvas.getContext('2d');
    const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
    const fmt = v => v.toLocaleString('en-US');
    const mono = (px, weight = 400) => `${weight} ${px}px "JetBrains Mono", monospace`;
    const TREE = '#3fa766', LIT = '#6fd08c', HEAD = 56, MAX_VIEW = 760, GUTTER = 14;
    const FLAME = '#ffb547';

    let W, dpr, cs, gridW, gridH, dim, lit;
    const tree = (g, x, y) => {
      g.beginPath();
      g.moveTo(x + cs * 0.5, y + cs * 0.1);
      g.lineTo(x + cs * 0.92, y + cs * 0.92);
      g.lineTo(x + cs * 0.08, y + cs * 0.92);
      g.closePath(); g.fill();
    };
    const forest = (color, alpha) => {
      const g = document.createElement('canvas');
      g.width = Math.ceil(gridW * dpr); g.height = Math.ceil(gridH * dpr);
      const x = g.getContext('2d');
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.fillStyle = color; x.globalAlpha = alpha;
      rows.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c] === '#') tree(x, c * cs, r * cs); });
      return g;
    };
    const resize = () => {
      dpr = devicePixelRatio || 1;
      W = Math.min(760, root.clientWidth - 32 || 760);
      cs = Math.min((W - 2 * GUTTER) / C, MAX_VIEW / R);
      gridW = cs * C; gridH = cs * R;
      canvas.width = W * dpr; canvas.height = (HEAD + gridH + 8) * dpr;
      canvas.style.height = (HEAD + gridH + 8) + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dim = forest(TREE, 0.6);
      lit = forest(LIT, 1);
    };
    resize();
    addEventListener('resize', resize);

    const cell = (x, y) => [x * cs + cs / 2, y * cs + cs / 2]; // [row, col] to canvas-grid px
    let p = from, done = 0, playing = true, then = performance.now(), raf = 0, lastLine = null;

    const draw = () => {
      const i = Math.min(to - 1, Math.floor(p));
      const st = steps[i], before = steps[Math.max(0, i - 1)];
      const frac = Math.min(1, p - i);
      const pr = [0, 1].map(k => before.scan[k] + (st.scan[k] - before.scan[k]) * frac);
      const col = { text: css('--text'), muted: css('--muted'), line: css('--line'), a: css('--accent'), a2: css('--accent-2') };
      const partCol = st.part ? col.a2 : col.a;
      const fade = Math.max(0, 1 - done / 1.5); // after the end, only the circles stay

      const tx = (pr[1] + 0.5) * cs, ty = (pr[0] + 0.5) * cs;
      const gx = (W - gridW) / 2, gy = HEAD;
      const lx = gx + tx, ly = gy + ty, rl = Math.max(cs * 7, 56);

      ctx.clearRect(0, 0, W, HEAD + gridH + 8);
      ctx.save();
      ctx.beginPath(); ctx.rect(0, HEAD, W, gridH); ctx.clip();
      ctx.drawImage(dim, gx, gy, gridW, gridH);
      ctx.save();
      ctx.beginPath(); ctx.arc(lx, ly, rl, 0, Math.PI * 2); ctx.clip();
      ctx.globalAlpha = fade;
      ctx.drawImage(lit, gx, gy, gridW, gridH);
      ctx.restore();

      // the last few squares are outlined, and the newest flash
      const flashSteps = Math.max(1, speed() * 0.35), TRAIL = 40, fresh = [];
      const corners = q => [q.A, q.B, q.D, q.C].map(([r, c]) => [gx + (c + 0.5) * cs, gy + (r + 0.5) * cs]);
      const outline = (s, lw, alpha) => {
        const q = sq[s], pts = corners(q);
        ctx.beginPath(); ctx.moveTo(...pts[0]); for (const pt of pts.slice(1)) ctx.lineTo(...pt); ctx.closePath();
        ctx.lineWidth = lw; ctx.globalAlpha = alpha; ctx.strokeStyle = q.part ? col.a2 : col.a;
        ctx.stroke();
      };
      // every tree that has been part of a square keeps a circle
      const members = new Map();
      for (let s = 0; s < st.sqEnd; s++) for (const [x, y] of corners(sq[s])) members.set(`${x},${y}`, [x, y]);
      ctx.beginPath();
      for (const [x, y] of members.values()) { ctx.moveTo(x + 3.2, y); ctx.arc(x, y, 3.2, 0, Math.PI * 2); }
      ctx.fillStyle = FLAME; ctx.fill();
      ctx.lineJoin = 'round';
      for (let s = Math.max(0, st.sqEnd - TRAIL); s < st.sqEnd; s++) {
        if (sq[s].at > p + done * speed() - flashSteps) fresh.push(s); else outline(s, 1.2, 0.55 * fade);
      }
      for (const s of fresh) outline(s, 3, fade * Math.max(0.2, 1 - (p - sq[s].at) / flashSteps));
      const nodes = (s, radius) => {
        for (const [x, y] of corners(sq[s])) {
          ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      };
      ctx.globalAlpha = fade; ctx.fillStyle = FLAME; ctx.strokeStyle = '#3a2400'; ctx.lineWidth = 1;
      for (let s = Math.max(0, st.sqEnd - TRAIL); s < st.sqEnd; s++) nodes(s, fresh.includes(s) ? 5 : 3.2);
      ctx.globalAlpha = 1;

      // the lantern
      const flicker = 1 + 0.06 * Math.sin(then / 90) + 0.04 * Math.sin(then / 37);
      const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, rl * flicker);
      glow.addColorStop(0, 'rgba(255, 214, 140, 0.75)');
      glow.addColorStop(0.35, 'rgba(255, 170, 60, 0.3)');
      glow.addColorStop(1, 'rgba(255, 140, 30, 0)');
      ctx.globalAlpha = fade; ctx.fillStyle = glow;
      ctx.fillRect(lx - rl * 2, ly - rl * 2, rl * 4, rl * 4);
      ctx.fillStyle = FLAME;
      ctx.beginPath(); ctx.arc(lx, ly, 3 * flicker, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();

      // the row being searched
      const ry = gy + (st.scan[0] + 0.5) * cs;
      ctx.globalAlpha = fade; ctx.fillStyle = FLAME;
      ctx.beginPath(); ctx.moveTo(gx - 2, ry); ctx.lineTo(gx - 12, ry - 6); ctx.lineTo(gx - 12, ry + 6); ctx.fill();
      ctx.globalAlpha = 1;

      ctx.textAlign = 'left';
      ctx.font = mono(18, 600);
      ctx.fillStyle = partCol;
      ctx.fillText(`squares ${fmt(st.count)}`, 0, 24);
      ctx.textAlign = 'right';
      ctx.font = mono(12);
      ctx.fillStyle = col.muted;
      ctx.fillText(st.part ? 'part 2 · any rotation' : 'part 1 · grid-aligned', W, 16);
      if (st.part) {
        ctx.textAlign = 'left'; ctx.fillText(`part 1 found ${fmt(part1Total)}`, 0, 44);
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
