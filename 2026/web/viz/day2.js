// The robot drives forward along the line of waypoints, wrapped into rows so each color
// makes a stripe, and the ground behind it gets tended. Part 1 follows the program tape;
// part 2 starts over, drawing from six color bins, past the flag where part 1 stopped.
// Only $program, $steps and $dist are watched: every hop follows from them.
(window.AOC_VIZ ??= {})[2] = {
  watch: ['$program', '$steps', '$dist'],

  play(root, trace, { speed, onPos, onLine, part }) {
    const CYCLE = 'roygbv';
    const COLORS = { r: '#e5484d', o: '#f76b15', y: '#f5c518', g: '#30a46c', b: '#3e63dd', v: '#8e4ec6' };
    const program = String(trace.find(t => t[0] === '$program' && t[1])?.[1] ?? '').trim();
    const N = program.length;

    const hops = []; // { part, from, to, line }
    let at1 = 0, at2 = 0, k = 0;
    for (const [name, v, line] of trace) {
      const d = Number(v);
      if (name === '$steps' && d > at1 && CYCLE[d % 6] === program[k]) {
        hops.push({ part: 1, from: at1, to: d, line });
        at1 = d; k++;
      } else if (name === '$dist' && d > at2) {
        // one write can cover a short hop and then a whole run of sixes
        for (let len = (d - at2) % 6 || 6; at2 < d; at2 += len, len = 6) hops.push({ part: 2, from: at2, to: at2 + len, line });
      }
    }
    if (!hops.length) { root.textContent = 'nothing to show'; return { stop() {}, play() {}, seek() {} }; }
    const [from, to] = part === 1 ? [0, hops.filter(h => h.part === 1).length] : part === 2 ? [hops.filter(h => h.part === 1).length, hops.length] : [0, hops.length];
    const end1 = at1, far = Math.max(at1, at2);
    const total = Object.fromEntries([...CYCLE].map(c => [c, program.split(c).length - 1]));

    const canvas = document.createElement('canvas');
    root.append(canvas);
    const ctx = canvas.getContext('2d');
    const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
    const fmt = v => v.toLocaleString('en-US');
    const mono = (px, weight = 400) => `${weight} ${px}px "JetBrains Mono", monospace`;

    let W, H, cols, cell, mapW, fieldTop, fieldH;
    const resize = () => {
      const dpr = devicePixelRatio || 1;
      W = Math.min(760, root.clientWidth - 32 || 760);
      const narrow = W < 520;
      cols = narrow ? 12 : 24;
      mapW = narrow ? 64 : 110;
      cell = (W - mapW - 12) / cols;
      fieldTop = 104;
      fieldH = narrow ? 260 : 320;
      H = fieldTop + fieldH + 4;
      canvas.width = W * dpr; canvas.height = H * dpr;
      canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    addEventListener('resize', resize);

    const header = (part, pos, done, col) => {
      ctx.textAlign = 'left';
      ctx.font = mono(18, 600);
      ctx.fillStyle = part === 1 ? col.a : col.a2;
      ctx.fillText(`distance ${fmt(Math.round(pos))}`, 0, 18);
      ctx.textAlign = 'right';
      ctx.font = mono(12);
      ctx.fillStyle = col.muted;
      ctx.fillText(part === 1 ? 'part 1 · as written' : 'part 2 · furthest first', W, 12);
      ctx.fillText(`instruction ${fmt(done)} / ${fmt(N)}`, W, 28);
    };

    const tape = (done, col) => {
      const cw = 20, per = Math.floor(W / cw);
      const start = Math.max(0, Math.min(done - 3, N - per));
      ctx.textAlign = 'center';
      ctx.font = mono(14, 600);
      for (let i = 0; i < per && start + i < N; i++) {
        const j = start + i, c = program[j];
        ctx.globalAlpha = j < done ? 0.25 : 1;
        ctx.fillStyle = COLORS[c] ?? col.muted;
        ctx.fillRect(i * cw + 1, 54, cw - 2, 26);
        ctx.fillStyle = c === 'y' ? '#111' : '#fff';
        ctx.fillText(c, i * cw + cw / 2, 72);
        if (j === done) {
          ctx.strokeStyle = col.text; ctx.lineWidth = 2;
          ctx.strokeRect(i * cw, 52, cw, 30);
        }
      }
      ctx.globalAlpha = 1;
    };

    const bins = (left, next, col) => {
      const bw = W / 6, most = Math.max(...Object.values(total), 1);
      [...CYCLE].forEach((c, i) => {
        const h = 40 * left[c] / most, x = i * bw + 3;
        ctx.fillStyle = col.line;
        ctx.fillRect(x, 40, bw - 6, 40);
        ctx.fillStyle = COLORS[c];
        ctx.fillRect(x, 80 - h, bw - 6, h);
        if (c === next) {
          ctx.strokeStyle = col.text; ctx.lineWidth = 2;
          ctx.strokeRect(x - 1, 39, bw - 4, 42);
        }
        ctx.textAlign = 'center';
        ctx.font = mono(11);
        ctx.fillStyle = col.muted;
        ctx.fillText(`${c} ${fmt(left[c])}`, x + (bw - 6) / 2, 94);
      });
    };

    const field = (part, pos, target, col) => {
      const rows = Math.ceil(fieldH / cell) + 1;
      // the camera keeps the robot's row a little above the middle
      const top = Math.max(0, pos / cols - fieldH / cell * 0.45);
      ctx.save();
      ctx.beginPath(); ctx.rect(0, fieldTop, cols * cell, fieldH); ctx.clip();
      const xy = i => [(i % cols) * cell, fieldTop + (Math.floor(i / cols) - top) * cell];
      const first = Math.floor(top) * cols;
      for (let i = first; i < first + rows * cols; i++) {
        const [x, y] = xy(i), done = i <= pos;
        ctx.fillStyle = done ? '#6b4a2f' : '#8a8f45';
        ctx.globalAlpha = done ? 0.75 : 0.28;
        ctx.fillRect(x, y, cell - 1, cell - 1);
        ctx.globalAlpha = done ? 1 : 0.65;
        ctx.fillStyle = COLORS[CYCLE[i % 6]];
        ctx.beginPath(); ctx.arc(x + cell / 2, y + cell / 2, cell * 0.2, 0, Math.PI * 2); ctx.fill();
        if (done && cell > 9) { // a sprout where the robot has watered
          ctx.strokeStyle = '#5fd07a'; ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x + cell * 0.15, y + cell * 0.65); ctx.lineTo(x + cell * 0.25, y + cell * 0.9);
          ctx.lineTo(x + cell * 0.38, y + cell * 0.65);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        if (i === target) {
          ctx.strokeStyle = col.text; ctx.lineWidth = 2;
          ctx.strokeRect(x, y, cell - 1, cell - 1);
        }
        if (part === 2 && i === end1) flag(x + cell / 2, y + cell / 2, cell, col);
      }
      // the robot, gliding between waypoints; at a row's end it slides in from the left
      const whole = Math.floor(pos);
      const [x, y] = xy(whole);
      robot(x + (pos - whole) * cell + cell / 2, y + cell / 2, cell, col);
      ctx.restore();
    };

    const robot = (x, y, s, col) => {
      const r = Math.max(6, s * 0.55);
      ctx.fillStyle = '#222';
      ctx.fillRect(x - r, y - r * 0.9, r * 2, r * 0.4);
      ctx.fillRect(x - r, y + r * 0.5, r * 2, r * 0.4);
      ctx.fillStyle = '#d8dde6';
      ctx.fillRect(x - r * 0.75, y - r * 0.6, r * 1.5, r * 1.2);
      ctx.strokeStyle = col.text; ctx.lineWidth = 1.5;
      ctx.strokeRect(x - r * 0.75, y - r * 0.6, r * 1.5, r * 1.2);
      ctx.fillStyle = '#222';
      ctx.fillRect(x + r * 0.15, y - r * 0.3, r * 0.35, r * 0.6);
    };

    const flag = (x, y, s, col) => {
      const h = Math.max(14, s * 1.4);
      ctx.strokeStyle = col.text; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
      ctx.fillStyle = col.a;
      ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x + h * 0.65, y - h * 0.75); ctx.lineTo(x, y - h * 0.5); ctx.fill();
    };

    // the whole drive as one bar, top to bottom
    const map = (part, pos, col) => {
      const x = W - mapW, at = n => fieldTop + fieldH * n / far;
      ctx.fillStyle = col.line;
      ctx.fillRect(x, fieldTop, 14, fieldH);
      ctx.fillStyle = part === 1 ? col.a : col.a2;
      ctx.fillRect(x, fieldTop, 14, at(pos) - fieldTop);
      if (part === 2) {
        ctx.fillStyle = col.text;
        ctx.fillRect(x - 3, at(end1), 22, 2);
        ctx.textAlign = 'left';
        ctx.font = mono(11);
        ctx.fillText('part 1', x + 22, at(end1) - 2);
        ctx.fillText(fmt(end1), x + 22, at(end1) + 11);
      }
    };

    let p = from, playing = true, then = performance.now(), raf = 0, lastLine = null;

    const draw = () => {
      const i = Math.min(to - 1, Math.floor(p));
      const hop = hops[i];
      const frac = Math.min(1, p - i);
      const pos = hop.from + (hop.to - hop.from) * frac;
      const first2 = hops.findIndex(h => h.part === 2);
      const done = (hop.part === 1 ? i : i - first2) + (frac === 1 ? 1 : 0);
      const col = { text: css('--text'), muted: css('--muted'), line: css('--line'), a: css('--accent'), a2: css('--accent-2') };

      ctx.clearRect(0, 0, W, H);
      header(hop.part, pos, done, col);
      if (hop.part === 1) tape(done, col);
      else {
        const left = { ...total };
        for (let j = first2; j < first2 + done; j++) left[CYCLE[hops[j].to % 6]]--;
        bins(left, frac === 1 ? null : CYCLE[hop.to % 6], col);
      }
      field(hop.part, pos, frac === 1 ? null : hop.to, col);
      map(hop.part, pos, col);

      onPos(Math.floor(p) - from, to - from);
      if (hop.line !== lastLine) { onLine(hop.line); lastLine = hop.line; }
    };

    const frame = now => {
      const dt = Math.max(0, Math.min(0.1, (now - then) / 1000)); // the first frame can predate `then`
      then = now;
      if (playing) p = Math.min(to, p + dt * speed());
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
