// The obscured airfield. The lights start out lost in the fog. Part 1 finds them in the order the
// solution does, along one edge and then row by row, each flying into place and joining its wires,
// until the grid is whole and the light at its center lights up. Part 2 pins light 1 to its
// coordinates and flips and turns the whole grid through the orientations, until lights 2 and 3
// land on theirs too, then reads off where the last light is.
// Watches the first corner (@row), each light found ($next), the coordinates (@coords) and the
// orientation that fits (the last write to $i).
(window.AOC_VIZ ??= {})[6] = {
  watch: ['@coords', '@row', '$next', '$i'],

  prepare: trace => {
    const order = [], lines = [];
    let coords = [], fit = null, fitLine = 0, width = 1, walk = null;
    for (const [name, v, line] of trace) {
      if (name === '@coords') { if (!coords.length) coords = v.map(String); }
      else if (name === '@row') { if (!order.length) { order.push(String(v[0])); lines.push(line); } }
      else if (name === '$next') {
        if (v == null) continue;
        walk ??= line;
        if (line === walk) width++;
        order.push(String(v)); lines.push(line);
      } else { fit = Number(v); fitLine = line; }
    }
    return { order, lines, coords, fit, fitLine, width };
  },

  play(root, { order, lines, coords, fit, fitLine, width }, { input, speed, onPos, onLine, part }) {
    const n = order.length;
    if (!n) { root.textContent = 'nothing to show'; return { stop() {}, play() {}, seek() {} }; }
    const rows = Math.ceil(n / width), cx = (width - 1) / 2, cy = (rows - 1) / 2;
    const index = new Map(order.map((id, k) => [id, k]));
    const wires = [];
    for (const text of String(input).split('\n')) {
      const m = /^(\w+)-(.+)$/.exec(text.trim());
      if (!m) continue;
      for (const to of m[2].split(',')) {
        const a = index.get(m[1]), b = index.get(to);
        if (a != null && b != null) wires.push(Math.min(a, b), Math.max(a, b));
      }
    }
    const fog = order.map((_, k) => {
      const h = s => { const x = Math.sin((k + 1) * s) * 43758.5453; return x - Math.floor(x); };
      return [h(12.9898), h(78.233), h(39.425) * 6.28];
    });

    const FIND = 520, FLY = 45, CENTER = 130, TURN = 75, READ = 160;
    const n1 = FIND + CENTER, tries = (fit ?? 0) + 1, n2 = tries * TURN + READ, total = n1 + n2;
    const [from, to] = part === 1 ? [0, n1] : part === 2 ? [n1, total] : [0, total];

    const canvas = document.createElement('canvas');
    root.append(canvas);
    const ctx = canvas.getContext('2d');
    const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
    const mono = (px, weight = 400) => `${weight} ${px}px "JetBrains Mono", monospace`;
    const HEAD = 70;
    let W, side, dpr;
    const resize = () => {
      dpr = devicePixelRatio || 1;
      W = Math.min(620, root.clientWidth - 32 || 620);
      side = W;
      canvas.width = W * dpr; canvas.height = (HEAD + side) * dpr;
      canvas.style.height = HEAD + side + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    addEventListener('resize', resize);

    // variant i's map from a grid offset (column, row) to a screen offset (y down)
    const matrix = i => {
      const s1 = i & 1 ? -1 : 1, s2 = i & 2 ? -1 : 1;
      return i & 4 ? [0, s1, -s2, 0] : [s2, 0, 0, -s1];
    };
    const pose = i => {
      const [a, b, c, d] = matrix(i);
      return { turn: Math.atan2(c, a), flip: a * d - b * c };
    };
    const describe = i => {
      const { turn, flip } = pose(i), deg = (Math.round(turn / (Math.PI / 2)) + 4) % 4 * 90;
      const spin = deg ? `turned ${deg}°` : '';
      return flip < 0 ? ['flipped', spin].filter(Boolean).join(', ') : spin || 'as found';
    };
    const AS_FOUND = 1;
    const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
    const xy = s => String(s).split(',').map(Number);
    const special = [index.get('1'), index.get('2'), index.get('3')];
    const goal = index.get(coords[4]);
    const centre = Math.floor(rows / 2) * width + Math.floor(width / 2);
    const cartesian = (k, i) => {
      const [a, b, c, d] = matrix(i), one = special[0], [x1, y1] = xy(coords[1]);
      const dx = k % width - one % width, dy = Math.floor(k / width) - Math.floor(one / width);
      return [x1 + a * dx + b * dy, y1 - (c * dx + d * dy)];
    };

    let p = from, playing = true, last = performance.now(), raf = 0, lastLine = null;
    const sx = new Float32Array(n), sy = new Float32Array(n), landed = new Uint8Array(n);

    const draw = now => {
      const dark = parseInt(css('--panel').slice(1, 3), 16) < 128;
      const col = { text: css('--text'), muted: css('--muted'), line: css('--line'), a: css('--accent'), a2: css('--accent-2'), panel: css('--panel') };
      const lamp = dark ? '#ffc35a' : '#c77800', wire = dark ? '#7f93b8' : '#66758f';
      const good = dark ? '#4ade80' : '#15803d', bad = dark ? '#f87171' : '#dc2626';
      const t = Math.min(p, to), second = t > n1 || part === 2;
      ctx.clearRect(0, 0, W, HEAD + side);

      // the field
      ctx.save();
      ctx.beginPath(); ctx.roundRect(0, HEAD, W, side, 12);
      const ground = ctx.createRadialGradient(W / 2, HEAD + side / 2, 0, W / 2, HEAD + side / 2, side * 0.75);
      ground.addColorStop(0, dark ? '#131c2e' : '#e9edf3');
      ground.addColorStop(1, dark ? '#080c15' : '#cfd7e3');
      ctx.fillStyle = ground; ctx.fill(); ctx.clip();

      const step = side * 0.68 / Math.max(width - 1, rows - 1, 1);
      const mx = W / 2, my = HEAD + side / 2;
      let A = [1, 0, 0, 1], trying = 0, settled = 0, read = 0;
      if (second) {
        const q = t - n1;
        trying = Math.min(tries - 1, Math.floor(q / TURN));
        settled = ease((q - trying * TURN) / (TURN * 0.6));
        read = ease((q - tries * TURN) / (READ * 0.45));
        if (fit != null) {
          const a = pose(trying ? trying - 1 : AS_FOUND), b = pose(trying);
          let d = b.turn - a.turn;
          if (d > Math.PI + 0.01) d -= 2 * Math.PI;
          if (d < -Math.PI - 0.01) d += 2 * Math.PI;
          const th = a.turn + d * settled, f = a.flip + (b.flip - a.flip) * settled;
          A = [Math.cos(th), -f * Math.sin(th), Math.sin(th), f * Math.cos(th)];
        }
      }

      const found = second ? n : Math.min(n, t / (FIND - FLY) * n);
      const drift = now / 1400;
      for (let k = 0; k < n; k++) {
        const dx = (k % width - cx) * step, dy = (Math.floor(k / width) - cy) * step;
        const gx = mx + A[0] * dx + A[1] * dy, gy = my + A[2] * dx + A[3] * dy;
        const e = second ? 1 : ease((t - k / n * (FIND - FLY)) / FLY);
        landed[k] = e === 1;
        if (e === 1) { sx[k] = gx; sy[k] = gy; continue; }
        const [u, v, ph] = fog[k];
        const fx = u * W + Math.sin(drift + ph) * 7, fy = HEAD + v * side + Math.cos(drift * 0.8 + ph) * 7;
        sx[k] = fx + (gx - fx) * e; sy[k] = fy + (gy - fy) * e;
      }

      // wires between lights that have landed; before that, a faint sample of the tangle
      ctx.lineWidth = Math.min(1.5, Math.max(0.6, step / 7));
      ctx.strokeStyle = wire;
      ctx.beginPath();
      const loose = new Path2D(), skip = Math.max(1, Math.floor(wires.length / 700));
      for (let w = 0; w < wires.length; w += 2) {
        const a = wires[w], b = wires[w + 1];
        if (landed[a] && landed[b]) { ctx.moveTo(sx[a], sy[a]); ctx.lineTo(sx[b], sy[b]); }
        else if ((w / 2) % skip === 0) { loose.moveTo(sx[a], sy[a]); loose.lineTo(sx[b], sy[b]); }
      }
      ctx.globalAlpha = dark ? 0.42 : 0.38; ctx.stroke();
      ctx.globalAlpha = 0.06; ctx.stroke(loose);

      const r = Math.min(4, Math.max(1.1, step * 0.2));
      const lights = (test, size, alpha) => {
        ctx.globalAlpha = alpha; ctx.fillStyle = lamp; ctx.beginPath();
        for (let k = 0; k < n; k++) {
          if (!test(k)) continue;
          ctx.moveTo(sx[k] + size, sy[k]); ctx.arc(sx[k], sy[k], size, 0, 7);
        }
        ctx.fill();
      };
      lights(k => k >= found, r * 0.9, dark ? 0.2 : 0.28);
      if (dark) lights(k => k < found, r * 2.6, 0.1);
      lights(k => k < found, r, 1);
      ctx.globalAlpha = 1;

      const ring = (x, y, rad, color, lw = 2) => {
        ctx.strokeStyle = color; ctx.lineWidth = lw;
        ctx.beginPath(); ctx.arc(x, y, rad, 0, 7); ctx.stroke();
      };
      const dot = (x, y, rad, color) => {
        ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, rad, 0, 7); ctx.fill();
      };
      const tag = (text, x, y, color) => {
        ctx.font = mono(11, 600);
        const w = ctx.measureText(text).width + 12;
        x = Math.max(4, Math.min(W - w - 4, x - w / 2));
        y = Math.max(HEAD + 4, Math.min(HEAD + side - 24, y));
        ctx.fillStyle = col.panel; ctx.globalAlpha = 0.92;
        ctx.beginPath(); ctx.roundRect(x, y, w, 20, 6); ctx.fill();
        ctx.globalAlpha = 1; ctx.strokeStyle = color; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(text, x + 6, y + 10.5);
      };

      let title, sub, sub2 = '', subColor = col.muted, line;
      if (!second) {
        const show = ease((t - FIND) / (CENTER * 0.45));
        const count = Math.min(n, Math.ceil(found));
        if (show > 0) {
          const x = sx[centre], y = sy[centre], reach = side * 0.34 * show;
          ctx.strokeStyle = col.a; ctx.lineWidth = 1; ctx.globalAlpha = 0.7;
          ctx.setLineDash([4, 4]); ctx.beginPath();
          ctx.moveTo(x - reach, y); ctx.lineTo(x + reach, y); ctx.moveTo(x, y - reach); ctx.lineTo(x, y + reach);
          ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
          dot(x, y, Math.max(4, r * 1.7), col.a);
          ring(x, y, 12 + 40 * (1 - show), col.a);
          tag(`light ${order[centre]}`, x, y + 20, col.a);
          title = `the center light is ${order[centre]}`;
          sub = `${width} × ${rows} lights`;
          line = lines[n - 1] + 6;
        } else {
          title = 'following the wires';
          sub = `${count.toLocaleString('en-US')} of ${n.toLocaleString('en-US')} lights placed · ${count <= width ? 'walking the first edge' : `row ${Math.ceil(count / width)} of ${rows}`}`;
          line = lines[Math.max(0, count - 1)];
        }
      } else if (fit == null || special.includes(undefined)) {
        title = 'the grid'; sub = ''; line = lines[n - 1];
      } else {
        const one = special[0], done = settled === 1, right = trying === fit;
        const [x1, y1] = xy(coords[1]);
        let fits = true;
        for (let s = 0; s < 3; s++) {
          const [tx, ty] = xy(coords[s + 1]), k = special[s];
          const gx = sx[one] + (tx - x1) * step, gy = sy[one] - (ty - y1) * step;
          const at = cartesian(k, trying), ok = at[0] === tx && at[1] === ty;
          fits &&= ok;
          const c = s === 0 ? good : !done ? col.a2 : ok ? good : bad;
          if (s && done && !ok) {
            ctx.strokeStyle = c; ctx.lineWidth = 1.2; ctx.setLineDash([3, 3]);
            ctx.beginPath(); ctx.moveTo(sx[k], sy[k]); ctx.lineTo(gx, gy); ctx.stroke(); ctx.setLineDash([]);
          }
          ctx.globalAlpha = 1 - read * 0.6;
          ring(gx, gy, 12, c, 1.8);
          dot(sx[k], sy[k], 8.5, c);
          ctx.fillStyle = dark ? '#080c15' : '#fff'; ctx.font = mono(11, 600);
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(String(s + 1), sx[k], sy[k] + 0.5);
          ctx.globalAlpha = 1;
        }
        sub = [2, 3].map(s => {
          const [x, y] = cartesian(special[s - 1], trying);
          return `light ${s} wants ${coords[s]}` + (done ? `, is at ${x},${y} ${String([x, y]) === coords[s] ? '✓' : '✗'}` : '');
        });
        [sub, sub2] = sub;
        if (done) subColor = fits ? good : bad;
        title = `orientation ${trying + 1}: ${describe(trying)}`;
        line = fitLine;
        if (read > 0 && right && goal != null) {
          const x = sx[goal], y = sy[goal], at = cartesian(goal, fit).join(',');
          dot(x, y, Math.max(5, r * 1.8), col.a2);
          ring(x, y, 13 + 50 * (1 - read), col.a2, 2.2);
          ctx.globalAlpha = read;
          tag(`light ${coords[4]} → ${at}`, x, y + 22, col.a2);
          ctx.globalAlpha = 1;
          title = `light ${coords[4]} is at ${at}`;
          line = fitLine + 1;
        }
        // the airfield's axes
        const ox = 22, oy = HEAD + side - 22;
        ctx.strokeStyle = ctx.fillStyle = col.muted; ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(ox, oy - 34); ctx.lineTo(ox, oy); ctx.lineTo(ox + 34, oy);
        ctx.moveTo(ox - 4, oy - 28); ctx.lineTo(ox, oy - 34); ctx.lineTo(ox + 4, oy - 28);
        ctx.moveTo(ox + 28, oy - 4); ctx.lineTo(ox + 34, oy); ctx.lineTo(ox + 28, oy + 4);
        ctx.stroke();
        ctx.font = mono(11); ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText('x', ox + 39, oy); ctx.fillText('y', ox - 3, oy - 43);
      }
      ctx.restore();

      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      const fits = (text, px, weight) => {
        ctx.font = mono(px, weight);
        const w = ctx.measureText(text).width;
        if (w > W) ctx.font = mono(px * W / w, weight);
        return text;
      };
      ctx.fillStyle = second ? col.a2 : col.a;
      ctx.fillText(fits(title, 16, 600), 0, 20);
      ctx.fillStyle = subColor;
      ctx.fillText(fits(sub, 12, 400), 0, 41);
      if (sub2) ctx.fillText(fits(sub2, 12, 400), 0, 58);

      onPos(Math.floor(t) - from, to - from);
      if (line !== lastLine) { onLine(line); lastLine = line; }
    };

    const frame = now => {
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
      last = now;
      if (playing && p < to) p = Math.min(to, p + dt * speed());
      draw(now);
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
