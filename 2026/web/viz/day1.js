// Dusty Shed: one column per distinct ID, its height how often it was read.
// Reading the list grows the columns in first-seen order. Then the solution sorts the
// IDs by how often they were read and multiplies the first three: part 1 takes the
// most-read ones, part 2 the least-read. The trace only has $_ and $p, so the counts
// are rebuilt from the lines the reading loop takes into $_.
(window.AOC_VIZ ??= {})[1] = {
  watch: ['$_', '$p'],

  play(root, trace, { speed, onPos, onLine, part }) {
    // The reading loop is the first $_ write, and it's the only one on its line.
    const readLine = trace.find(([n]) => n === '$_')?.[2];
    const pLines = trace.filter(([n]) => n === '$p').map(([, , l]) => l);
    if (readLine === undefined || !pLines.length) {
      root.textContent = 'nothing to show';
      return { stop() {}, play() {}, seek() {} };
    }

    // A $p write on the factor line multiplies; the one on the other line starts a part.
    // Each factor's ID is the $_ the foreach set just before it.
    const countOf = l => pLines.filter(x => x === l).length;
    const factorLine = pLines.reduce((best, l) => countOf(l) > countOf(best) ? l : best, pLines[0]);

    const reads = trace.filter(([n, , l]) => n === '$_' && l === readLine)
      .map(([, v, l]) => ({ kind: 'id', id: v.replace(/\s+$/, ''), line: l }));
    const products = [];
    let nth = 0, item = null;
    for (const [n, v, l] of trace) {
      if (n === '$_') { if (l !== readLine) item = v; }
      else if (n === '$p') {
        if (l !== factorLine) { nth++; products.push({ kind: 'reset', part: nth, line: l }); }
        else products.push({ kind: 'factor', part: nth, id: item, value: Number(v), line: l });
      }
    }

    const counts = new Map();
    for (const b of reads) counts.set(b.id, (counts.get(b.id) ?? 0) + 1);
    const firstSeen = [...counts.keys()];
    const sortedBy = dir => firstSeen.slice().sort((a, b) => dir * (counts.get(b) - counts.get(a)));
    const sortLine = part => products.find(b => b.part === part)?.line ?? readLine;
    const RATE = 8; // beats per step: one ID line is one beat, so 2000 steps/s finishes the input in under a second
    const SORT_BEATS = 120; // a slide takes this many beats: half a second at the default speed
    // both parts need the whole list read, so a view of one part starts with the reading too
    const solve = (nth, dir, label) => [
      { kind: 'sort', order: sortedBy(dir), label, line: sortLine(nth) },
      ...Array(SORT_BEATS).fill({ kind: 'hold', line: sortLine(nth) }),
      ...products.filter(b => b.part === nth),
    ];
    const beats = [
      ...reads,
      ...(part === 2 ? [] : solve(1, 1, 'most read first')),
      ...(part === 1 ? [] : solve(2, -1, 'least read first')),
    ];

    const N = counts.size;
    const maxCount = Math.max(...counts.values());

    const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
    const fmt = v => v.toLocaleString('en-US');
    const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
    const canvas = document.createElement('canvas');
    root.append(canvas);
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0;
    const plotL = 16, plotT = 100, plotGap = 30;
    let plotR = 0, plotB = 0, colW = 1;
    const resize = () => {
      const dpr = devicePixelRatio || 1;
      W = Math.min(760, root.clientWidth - 32 || 760);
      H = Math.max(260, Math.round(W * 0.62));
      canvas.width = W * dpr; canvas.height = H * dpr;
      canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      plotR = W - 16; plotB = H - plotGap;
      colW = (plotR - plotL) / N;
    };
    resize();
    addEventListener('resize', resize);

    let ptr, tally, order, lines, cur, sortAnim, shown, prod, sortMode;
    const restart = () => {
      ptr = 0; tally = new Map(); order = []; lines = 0; cur = null;
      sortAnim = null; shown = new Map(); prod = { 1: null, 2: null }; sortMode = '';
    };
    restart();

    const apply = b => {
      if (b.kind === 'id') {
        if (!tally.has(b.id)) { tally.set(b.id, 0); order.push(b.id); }
        tally.set(b.id, tally.get(b.id) + 1);
        cur = b.id; lines++;
      } else if (b.kind === 'sort') {
        sortAnim = { from: new Map(shown), start: ptr - 1 };
        order = b.order.slice();
        sortMode = b.label;
        cur = null;
      } else if (b.kind === 'reset') {
        prod[b.part] = { ids: [], value: 1 };
      } else if (b.kind === 'factor') {
        prod[b.part].ids.push(b.id);
        prod[b.part].value = b.value;
      }
    };

    const lineText = part => {
      const pr = prod[part];
      if (!pr) return '';
      return `part ${part}  ${pr.ids.length ? pr.ids.join(' × ') + ' = ' : ''}${pr.value}`;
    };

    let p = 0, playing = true, last = performance.now(), raf = 0, lastLine = null;

    const draw = () => {
      const target = Math.min(beats.length, Math.floor(p));
      if (target < ptr) restart();
      while (ptr < target) apply(beats[ptr++]);

      const col = { text: css('--text'), muted: css('--muted'), line: css('--line'), a: css('--accent'), a2: css('--accent-2') };
      ctx.clearRect(0, 0, W, H);

      // top rows: the two products as they build up, and the reading progress
      ctx.textAlign = 'left';
      ctx.font = '600 14px "JetBrains Mono", monospace';
      ctx.fillStyle = col.a; ctx.fillText(lineText(1), 12, 22);
      ctx.fillStyle = col.a2; ctx.fillText(lineText(2), 12, part === 2 ? 22 : 44);
      ctx.font = '12px "JetBrains Mono", monospace';
      ctx.fillStyle = col.muted;
      ctx.fillText(`lines read ${fmt(lines)} / ${fmt(reads.length)}`, 12, 66);
      ctx.textAlign = 'right';
      ctx.fillText(sortMode, W - 12, 66);

      // baseline and bottom caption
      ctx.strokeStyle = col.line; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(plotL, plotB); ctx.lineTo(plotR, plotB); ctx.stroke();
      ctx.textAlign = 'left';
      ctx.fillStyle = col.muted;
      ctx.fillText(`${N} distinct IDs · bar height = times read`, plotL, H - 10);

      // columns: in order, sliding between orders when a sort lands
      const f = !sortAnim ? 1 : ease((p - sortAnim.start) / SORT_BEATS);
      const inP1 = prod[1]?.ids ?? [], inP2 = prod[2]?.ids ?? [];
      const bw = colW < 3 ? colW : colW * 0.8; // gaps between hairline bars only make moiré
      const nextShown = new Map();
      order.forEach((id, i) => {
        const tx = plotL + (i + 0.5) * colW;
        const from = sortAnim?.from.get(id) ?? tx;
        const x = sortAnim ? from + (tx - from) * f : tx;
        nextShown.set(id, x);

        const h = tally.get(id) / maxCount * (plotB - plotT);
        const hot = inP1.includes(id) ? col.a : inP2.includes(id) ? col.a2 : id === cur ? col.text : null;
        ctx.fillStyle = hot ?? col.muted;
        ctx.globalAlpha = hot || id === cur ? 1 : 0.4;
        const w = hot ? Math.max(3, bw) : bw; // the three picks stay visible among hundreds of bars
        ctx.fillRect(x - w / 2, plotB - h, w, h);
        ctx.globalAlpha = 1;

        // the three product IDs are named in the rows above, so bar labels only fit when the bars are wide
        if (id === cur || (hot && colW >= 18)) {
          const label = id === cur ? `${id} ×${tally.get(id)}` : id;
          ctx.font = '12px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = hot;
          const tw = ctx.measureText(label).width / 2;
          ctx.fillText(label, Math.min(plotR - tw, Math.max(plotL + tw, x)), plotB - h - 6);
        }
      });
      shown = nextShown;

      onPos(ptr, beats.length);
      const ln = ptr > 0 ? beats[ptr - 1].line : null;
      if (ln !== null && ln !== lastLine) { onLine(ln); lastLine = ln; }
    };

    const frame = now => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (playing && p < beats.length) p = Math.min(beats.length, p + dt * speed() * RATE);
      draw();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return {
      stop: () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); },
      play: on => { playing = on; },
      seek: f => { p = f * beats.length; },
    };
  },
};
