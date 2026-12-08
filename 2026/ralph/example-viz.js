// Example viz, from the day 0 rehearsal (2024 day 1). Not loaded by the site:
// a pattern to copy. It watched the solution's @left, @right, $sum and $score.
// Two number lines, left list and right list. Part 1 joins the
// sorted lists pair by pair (the slant of each rung is its distance); part 2
// lights up every left number that also appears on the right, thicker the more
// often it does. Driven by the taps on @left, @right, $sum and $score.
(window.AOC_VIZ ??= {})[0] = {
  watch: ['@left', '@right', '$sum', '$score'],

  play(root, trace, { speed, onPos, onLine, part }) {
    let L = [], R = [];
    const steps = []; // { part, k, total, line }
    let k1 = 0, k2 = 0;
    for (const [name, v, line] of trace) {
      if (name === '@left') L = v.map(Number);
      else if (name === '@right') R = v.map(Number);
      else if (name === '$sum') steps.push({ part: 1, k: k1++, total: Number(v), line });
      else if (name === '$score') steps.push({ part: 2, k: k2++, total: Number(v), line });
    }
    const n = Math.min(L.length, R.length);
    if (!n) { root.textContent = 'nothing to show'; return { stop() {}, play() {}, seek() {} }; }

    const [from, to] = part === 1 ? [0, steps.filter(s => s.part === 1).length] : part === 2 ? [steps.filter(s => s.part === 1).length, steps.length] : [0, steps.length];
    const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
    const canvas = document.createElement('canvas');
    root.append(canvas);
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0;
    const resize = () => {
      const dpr = devicePixelRatio || 1;
      W = Math.min(760, root.clientWidth - 32 || 760);
      H = Math.round(W * 0.62);
      canvas.width = W * dpr; canvas.height = H * dpr;
      canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    addEventListener('resize', resize);

    const lo = Math.min(L[0], R[0]), hi = Math.max(L[n - 1], R[n - 1]);
    const maxDist = Math.max(1, ...L.map((x, i) => Math.abs(x - R[i])));
    const pad = { t: 76, b: 22 };
    const y = v => pad.t + (hi === lo ? 0.5 : (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
    const xl = () => W * 0.22, xr = () => W * 0.78;
    const count = new Map();
    for (const r of R) count.set(r, (count.get(r) ?? 0) + 1);
    const maxCount = Math.max(...count.values());
    const fmt = v => v.toLocaleString('en-US');

    let p = from, playing = true, last = performance.now(), raf = 0, lastLine = 0;

    const draw = () => {
      const col = { text: css('--text'), muted: css('--muted'), line: css('--line'), a: css('--accent'), a2: css('--accent-2') };
      ctx.clearRect(0, 0, W, H);
      ctx.font = '12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';

      // axes and every value as a tick
      for (const [x, vals, label] of [[xl(), L, 'left'], [xr(), R, 'right']]) {
        ctx.strokeStyle = col.line; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, pad.t - 6); ctx.lineTo(x, H - pad.b + 6); ctx.stroke();
        ctx.strokeStyle = col.muted; ctx.globalAlpha = 0.35;
        ctx.beginPath();
        for (const v of vals) { ctx.moveTo(x - 5, y(v)); ctx.lineTo(x + 5, y(v)); }
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = col.muted;
        ctx.fillText(label, x, pad.t - 16);
      }
      ctx.textAlign = 'right';
      ctx.fillText(fmt(lo), xl() - 12, y(lo) + 4);
      ctx.fillText(fmt(hi), xl() - 12, y(hi) + 4);

      const done = Math.min(Math.floor(p), to);
      const p1Done = steps.slice(0, done).filter(s => s.part === 1).length;
      const p2Done = done - p1Done;

      // part 1 rungs
      ctx.lineWidth = 1;
      for (let k = 0; k < p1Done && k < n; k++) {
        const d = Math.abs(L[k] - R[k]) / maxDist;
        ctx.strokeStyle = col.a; ctx.globalAlpha = 0.12 + 0.6 * Math.sqrt(d);
        ctx.beginPath(); ctx.moveTo(xl(), y(L[k])); ctx.lineTo(xr(), y(R[k])); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (p1Done > 0 && p2Done === 0 && p1Done <= n) {
        const k = p1Done - 1;
        ctx.strokeStyle = col.text; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(xl(), y(L[k])); ctx.lineTo(xr(), y(R[k])); ctx.stroke();
        dot(xl(), y(L[k]), col.text); dot(xr(), y(R[k]), col.text);
      }

      // part 2 matches
      for (let k = 0; k < p2Done && k < n; k++) {
        const c = count.get(L[k]);
        if (!c) continue;
        ctx.strokeStyle = col.a2; ctx.lineWidth = 1 + 3 * c / maxCount; ctx.globalAlpha = 0.85;
        ctx.beginPath(); ctx.moveTo(xl(), y(L[k])); ctx.lineTo(xr(), y(L[k])); ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // totals
      const cur = steps[Math.max(0, done - 1)];
      const t1 = [...steps.slice(0, done)].reverse().find(s => s.part === 1)?.total ?? 0;
      const t2 = [...steps.slice(0, done)].reverse().find(s => s.part === 2)?.total ?? 0;
      ctx.textAlign = 'left';
      ctx.font = '600 14px "JetBrains Mono", monospace';
      ctx.fillStyle = col.a; ctx.fillText(`total distance  ${fmt(t1)}`, 12, 20);
      ctx.fillStyle = col.a2; ctx.fillText(`similarity  ${fmt(t2)}`, 12, 38);
      if (cur && done < steps.length) {
        ctx.textAlign = 'right'; ctx.font = '12px "JetBrains Mono", monospace'; ctx.fillStyle = col.muted;
        const k = cur.k;
        ctx.fillText(cur.part === 1
          ? `pair ${k + 1}: |${fmt(L[k])} − ${fmt(R[k])}|`
          : `${fmt(L[k])} × ${count.get(L[k]) ?? 0}`, W - 12, 20);
      }

      onPos(done - from, to - from);
      if (cur && cur.line !== lastLine && done < steps.length) { onLine(cur.line); lastLine = cur.line; }
    };
    const dot = (x, yy, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, yy, 3, 0, 7); ctx.fill(); };

    const frame = now => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (playing && p < to) p = Math.min(to, p + dt * speed());
      draw();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return {
      stop: () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); },
      play: on => { playing = on; },
      seek: f => { p = from + f * (to - from); },
    };
  },
};
