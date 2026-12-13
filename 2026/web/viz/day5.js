// The rhythmic microwave. Its screen starts at 0 and the solution presses every button on every
// value it can reach, breadth first. Each accepted press is one step. A new number lights the button,
// glows on the screen and appears in a square grid of values, just big enough for the part's highest
// (darker = fewer presses needed). A cache hit (a number already there) is amber and hollow, adds nothing, and shifts that
// cell's color toward violet. Part 1 stops at three presses, part 2 at four digits. Rejected presses
// are left out. The grid can also be shown in 3D (Skyline, Terrain or Search tree), where each value
// rises to its operation count. Arrows trace the path being tried, ticked axes mark the origin while
// the scene turns, the wheel zooms, a right-drag pans and a click pauses or resumes the turning.
// Watches the buttons (@ops), the value pressed on ($v, $d its press count) and the result ($n).
// kept across restarts. The view and height are shared; each part has its own camera and rotation.
const day5View = { mode: 'skyline', tall: 35, zoom: 92, cams: {} };

let day5Three;
const day5LoadThree = () => day5Three ??= new Promise((ok, fail) => {
  const s = document.createElement('script');
  s.src = 'vendor/three.min.js';
  s.onload = ok; s.onerror = fail;
  document.head.append(s);
});

// One mark per value on a 100-unit square. A newly reached value grows into place; in the search
// tree it grows out of the value it came from.
function day5Scene(canvas) {
  const T = window.THREE;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(devicePixelRatio || 1);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(35, 1, 1, 2000);
  const sky = new T.HemisphereLight(0xffffff, 0x555566, 0.85);
  scene.add(sky);
  const sun = new T.DirectionalLight(0xffffff, 0.45);
  sun.position.set(60, 120, 40);
  scene.add(sun);
  const dummy = new T.Object3D(), color = new T.Color(), bg = new T.Color();
  let world, built, G, cs, prog, style, slot, used, cubes, ground, lines, beam, ring, cross, ringHalo, crossHalo, onLight;
  const rod = new T.CylinderGeometry(1, 1, 1, 6), head = new T.ConeGeometry(1, 1, 10), UP = new T.Vector3(0, 1, 0);
  const trail = new Map();    // arrows along the path being tried, and the ones still fading out

  const dispose = () => world?.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
  const X = v => (v % G + 0.5) * cs - 50, Z = v => (Math.floor(v / G) + 0.5) * cs - 50;

  const text = (words, css, x, z, size = 40) => {
    const c = document.createElement('canvas');
    c.width = 320; c.height = 64;
    const g = c.getContext('2d');
    g.font = '600 34px "JetBrains Mono", monospace'; g.textAlign = 'center'; g.fillStyle = css;
    g.fillText(words, 160, 44);
    const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), depthWrite: false }));
    s.scale.set(size, size / 5, 1);
    s.position.set(x, 3, z);
    world.add(s);
  };

  // the flat view's two marks, drawn white so each material can tint them
  const mark = (draw, width, order) => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.strokeStyle = '#fff'; g.lineWidth = width; g.beginPath(); draw(g); g.stroke();
    const sprite = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), depthTest: false }));
    sprite.renderOrder = order;
    world.add(sprite);
    return sprite;
  };

  const build = s => {
    dispose();
    scene.remove(world);
    scene.add(world = new T.Group());
    G = s.G; cs = 100 / G;
    const N = G * G;
    prog = new Float32Array(N); style = new Float64Array(N); slot = new Int32Array(N).fill(-1); used = 0;
    cubes = ground = lines = null;
    trail.clear();
    bg.set(s.col.bg);
    onLight = bg.r > 0.5;    // full lighting washes the colors out against a white page
    sky.intensity = 0.85;
    sun.intensity = onLight ? 0.3 : 0.45;
    sky.groundColor.set(onLight ? 0xa0a0ac : 0x555566);    // keeps the sides of the bars from going muddy

    const base = new T.Mesh(new T.BoxGeometry(100, 0.4, 100), new T.MeshBasicMaterial({ color: s.col.muted, transparent: true, opacity: 0.12 }));
    base.position.y = -0.4;
    world.add(base);

    // quiet axes from a ring at value 0: along x the value counts up by 1, along z by a whole row
    const faint = new T.LineBasicMaterial({ color: s.col.muted, transparent: true, opacity: 0.5 });
    const line = points => world.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(points.map(p => new T.Vector3(...p))), faint));
    const origin = new T.Mesh(new T.RingGeometry(1.4, 1.9, 32), new T.MeshBasicMaterial({ color: s.col.muted, side: T.DoubleSide }));
    origin.rotation.x = -Math.PI / 2;
    origin.position.set(-52, 0, -52);
    world.add(origin);
    line([[-50, 0, -52], [53, 0, -52], [-52, 0, -50], [-52, 0, 53]]);
    const rows = G > 50 ? 10 : 5, at = i => (i + 0.5) * cs - 50;
    for (let i = 0; i < G; i++) {
      const col = i && i % 10 === 0, row = i && i % rows === 0;
      line([[at(i), 0, -52], [at(i), 0, col ? -55 : -53], [-52, 0, at(i)], [row ? -55 : -53, 0, at(i)]]);
      if (col) text(String(i), s.col.muted, at(i), -59, 36);
      if (row) text(i * G < 1000 ? String(i * G) : `${i * G / 1000}k`, s.col.muted, -61, at(i), 36);
    }
    text('0', s.col.muted, -57, -57, 36);
    text('+1', s.col.muted, 58, -52, 36);
    text(`+${G}`, s.col.muted, -52, 58, 36);

    beam = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(0, 14, 0)]), new T.LineBasicMaterial({ transparent: true, depthTest: false }));
    world.add(beam);
    // the wider white copies are outlines, so the marks read over dark bars on a light page
    const circle = g => g.arc(32, 32, 22, 0, 7);
    const saltire = g => { g.moveTo(13, 13); g.lineTo(51, 51); g.moveTo(51, 13); g.lineTo(13, 51); };
    ringHalo = mark(circle, 19, 4); ring = mark(circle, 9, 5);
    crossHalo = mark(saltire, 19, 4); cross = mark(saltire, 9, 5);

    if (s.mode === 'terrain') {
      const g = new T.PlaneGeometry(100 - cs, 100 - cs, G - 1, G - 1);
      g.rotateX(-Math.PI / 2);
      color.set(s.col.muted).lerp(bg, 0.75);
      g.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: N }, () => [color.r, color.g, color.b]).flat(), 3));
      ground = new T.Mesh(g, new T.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 0, side: T.DoubleSide }));
      world.add(ground);
    } else {
      cubes = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial(), N);
      dummy.scale.set(0, 0, 0); dummy.updateMatrix();
      for (let v = 0; v < N; v++) { cubes.setMatrixAt(v, dummy.matrix); cubes.setColorAt(v, color); }
      cubes.frustumCulled = false;
      world.add(cubes);
    }
    if (s.mode === 'tree') {
      const g = new T.BufferGeometry();
      for (const name of ['position', 'color']) g.setAttribute(name, new T.BufferAttribute(new Float32Array(N * 6), 3));
      g.setDrawRange(0, 0);
      lines = new T.LineSegments(g, new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: G > 50 ? 0.4 : 0.85 }));
      lines.frustumCulled = false;
      world.add(lines);
    }
  };

  const arrow = (a, b, color) => {
    const way = b.clone().sub(a), length = way.length(), tip = Math.min(3, length * 0.4);
    const both = new T.Group(), materials = [];
    const layer = (tint, shaftWidth, headWidth, extra, order) => {
      const material = new T.MeshBasicMaterial({ color: tint, transparent: true, depthTest: false });
      const shaft = new T.Mesh(rod, material), point = new T.Mesh(head, material);
      shaft.scale.set(shaftWidth, length - tip, shaftWidth); shaft.position.y = (length - tip) / 2;
      point.scale.set(headWidth, tip + extra, headWidth); point.position.y = length - tip / 2;
      shaft.renderOrder = point.renderOrder = order;
      both.add(shaft, point);
      materials.push(material);
    };
    if (onLight) layer('#fff', 0.6, 1.6, 0.9, 2);    // an outline, as for the marks
    layer(color, 0.28, 1, 0, 3);
    both.position.copy(a);
    both.quaternion.setFromUnitVectors(UP, way.normalize());
    world.add(both);
    return { both, materials, fade: 1 };
  };
  // Arrows from 0 to the value being pressed on, then the press itself (amber for a cache hit).
  // Whatever the search backs out of fades quickly.
  const trace = (s, height) => {
    const want = new Map(), node = v => new T.Vector3(X(v), v ? height(s.depth[v]) : 0, Z(v));
    const add = (u, v, color) => {
      const a = node(u), b = node(v);
      if (a.distanceTo(b) > 0.5) want.set(`${u} ${v} ${color} ${day5View.tall}`, [a, b, color]);
    };
    if (s.at < G * G && s.from < G * G) {
      for (let v = s.from, i = 0; v && i < 64; v = s.par[v], i++) add(s.par[v], v, onLight ? '#e11d48' : s.col.text);
      add(s.from, s.at, s.hit ? s.amber : onLight ? '#e11d48' : s.col.pc);
    }
    for (const [key, [a, b, color]] of want) {
      if (!trail.has(key)) trail.set(key, arrow(a, b, color));
      trail.get(key).fade = 1;
    }
    for (const [key, x] of trail) {
      if (!want.has(key)) x.fade -= s.dt * 5;
      for (const m of x.materials) m.opacity = Math.max(0, x.fade) * 0.95 * s.live;
      if (x.fade <= 0) { world.remove(x.both); x.materials.forEach(m => m.dispose()); trail.delete(key); }
    }
  };

  return {
    size: side => { renderer.setSize(side, side, false); canvas.style.width = canvas.style.height = side + 'px'; },
    draw(s) {
      const key = `${s.mode} ${s.gen} ${s.G} ${s.col.bg}`;
      if (key !== built) { build(s); built = key; }
      const { tall } = day5View, height = d => d / s.maxDepth * tall;
      let changed = false;
      for (let v = 0; v < G * G; v++) {
        const d = s.depth[v];
        if (!d) continue;
        const tint = s.tintOf(s.hits[v]), now = d * 100 + tint + tall * 10000;
        if (style[v] === now && prog[v] === 1) continue;
        prog[v] = Math.min(1, prog[v] + s.dt * 3);
        style[v] = now;
        changed = true;
        const e = prog[v] * (2 - prog[v]);
        color.set(s.shade(tint, d, s.maxDepth));
        if (ground) {
          ground.geometry.attributes.position.setY(v, height(d) * e);
          ground.geometry.attributes.color.setXYZ(v, color.r, color.g, color.b);
          continue;
        }
        cubes.setColorAt(v, color);
        if (lines) {
          const u = s.par[v], from = [X(u), height(d - 1), Z(u)], to = [X(v), height(d), Z(v)];
          const tip = from.map((a, i) => a + (to[i] - a) * e);
          dummy.position.set(...tip);
          dummy.scale.setScalar(cs * 0.7);
          if (slot[v] < 0) slot[v] = used++;
          lines.geometry.attributes.position.array.set([...from, ...tip], slot[v] * 6);
          lines.geometry.attributes.color.array.set([color.r, color.g, color.b, color.r, color.g, color.b], slot[v] * 6);
        } else {
          const h = Math.max(0.3, height(d) * e);
          dummy.position.set(X(v), h / 2, Z(v));
          dummy.scale.set(cs * 0.86, h, cs * 0.86);
        }
        dummy.updateMatrix();
        cubes.setMatrixAt(v, dummy.matrix);
      }
      if (changed) {
        if (ground) for (const a of Object.values(ground.geometry.attributes)) a.needsUpdate = true;
        else cubes.instanceMatrix.needsUpdate = cubes.instanceColor.needsUpdate = true;
        if (lines) {
          lines.geometry.setDrawRange(0, used * 2);
          lines.geometry.attributes.position.needsUpdate = lines.geometry.attributes.color.needsUpdate = true;
        }
      }
      trace(s, height);

      // a bar over the value just landed on, topped by a pulsing ring, or an amber X for a cache hit
      beam.visible = s.at < G * G && s.live > 0;
      ring.visible = beam.visible && !s.hit;
      cross.visible = beam.visible && s.hit;
      ringHalo.visible = ring.visible && onLight;
      crossHalo.visible = cross.visible && onLight;
      const top = height(s.depth[s.at] ?? 0), [sign, halo] = s.hit ? [cross, crossHalo] : [ring, ringHalo];
      const mark_ = s.hit ? s.amber : onLight ? '#e11d48' : s.col.text;
      beam.position.set(X(s.at), top, Z(s.at));
      for (const m of [sign, halo]) {
        m.position.set(X(s.at), top + 14, Z(s.at));
        m.scale.setScalar(s.hit ? 7 : 6 + 8 * s.press);
        m.material.opacity = s.live;
      }
      for (const m of [beam, sign]) m.material.color.set(mark_);
      beam.material.opacity = s.live;

      if (s.cam.spin) s.cam.yaw += s.dt * 0.15;
      const { yaw, pitch, zoom } = s.cam, r = 25000 / zoom, mid = tall / 2 - 8;
      camera.position.set(r * Math.cos(pitch) * Math.sin(yaw), mid + r * Math.sin(pitch), r * Math.cos(pitch) * Math.cos(yaw));
      camera.lookAt(0, mid, 0);
      camera.translateX(-s.cam.panX);
      camera.translateY(s.cam.panY);
      renderer.render(scene, camera);
    },
    dispose: () => { dispose(); renderer.dispose(); renderer.forceContextLoss(); },
  };
}

(window.AOC_VIZ ??= {})[5] = {
  watch: ['@ops', '@todo', '$v', '$d', '$n'],

  prepare: trace => {
    let ops = [], phase = -1, seen = null, d = 0, k = 0, src = '0', sum = 0;
    const parts = [];
    for (const [name, v, line] of trace) {
      if (name === '@ops') ops = v.map(o => [o[0], o[1], o[2]]);
      else if (name === '@todo') { phase++; seen = new Set(); sum = 0; parts.push({ src: [], k: [], n: [], d: [], line: [], sum: [], hit: [], found: [] }); }
      else if (name === '$v') src = String(v);
      else if (name === '$d') { d = Number(v); k = 0; }
      else if (name === '$n') {
        const key = String(v), kk = k++;
        if (phase === 0 ? d + 1 > 3 : Number(v) > 9999) continue;
        const hit = seen.has(key);
        if (!hit) { seen.add(key); sum += Number(v); }
        const p = parts[phase];
        p.src.push(src); p.k.push(kk); p.n.push(key); p.d.push(d + 1); p.line.push(line); p.sum.push(sum); p.hit.push(hit); p.found.push(seen.size);
      }
    }
    // fixed per part, so a cell's color doesn't drift as the maximum grows during playback
    for (const p of parts) {
      const hits = {};
      p.grid = Math.min(100, Math.ceil(Math.sqrt(p.n.reduce((max, n) => Math.max(max, Number(n)), 0) + 1)));
      p.maxDepth = p.d.reduce((max, d) => Math.max(max, d), 1);
      p.maxHits = p.n.reduce((max, n, i) => p.hit[i] ? Math.max(max, hits[n] = (hits[n] || 0) + 1) : max, 0);
    }
    return { ops, parts };
  },

  play(root, { ops, parts }, { speed, onPos, onLine, part }) {
    const n1 = parts[0].n.length, total = n1 + parts[1].n.length;
    if (!total) { root.textContent = 'nothing to show'; return { stop() {}, play() {}, seek() {} }; }
    const [from, to] = part === 1 ? [0, n1] : part === 2 ? [n1, total] : [0, total];

    const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
    const fmt = v => Number(v).toLocaleString('en-US');
    const mono = (px, weight = 400) => `${weight} ${px}px "JetBrains Mono", monospace`;
    const label = ([kind, a, b]) => kind === '' ? `[${a}]` : kind === '->' ? `[${a}->${b}]` : kind === '*' || kind === '/' ? `[${kind}${a}]` : `[${kind}]`;
    const bar = document.createElement('div'), wrap = document.createElement('div');
    const canvas = document.createElement('canvas'), glCanvas = document.createElement('canvas');
    bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;padding:12px 16px 0';
    wrap.style.cssText = 'position:relative;margin:0 auto';
    glCanvas.style.cssText = 'position:absolute;margin:0;max-width:none;cursor:grab;touch-action:none';
    wrap.append(canvas, glCanvas);
    root.append(wrap);
    const lead = root === root.parentElement.firstElementChild;    // side by side, the first view owns the toolbar
    if (lead) root.parentElement.before(bar);
    const ctx = canvas.getContext('2d');

    const buttons = [['skyline', 'Skyline'], ['terrain', 'Terrain'], ['tree', 'Search tree'], ['flat', 'Flat']].map(([mode, name]) => {
      const b = bar.appendChild(document.createElement('button'));
      b.textContent = name;
      b.onclick = () => { day5View.mode = mode; };
      return [mode, b];
    });
    const sliders = [['tall', 'height', 5, 90], ['zoom', 'zoom', 40, 400]].map(([prop, name, min, max]) => {
      const l = bar.appendChild(document.createElement('label'));
      const input = document.createElement('input');
      Object.assign(input, { type: 'range', min, max, value: day5View[prop] });
      input.style.cssText = 'width:90px;vertical-align:middle;margin-left:6px';
      input.oninput = () => {
        day5View[prop] = +input.value;
        if (prop === 'zoom') cam.zoom = day5View.zoom;
      };
      l.style.fontSize = '12px';
      l.append(name, input);
      return [prop, l, input];
    });

    const cam = day5View.cams[part || 0] ??= { yaw: 0.7, pitch: 0.65, zoom: day5View.zoom, spin: true, panX: 0, panY: 0 };
    let drag = null, moved = 0, scene3d = null;
    glCanvas.oncontextmenu = e => e.preventDefault();
    glCanvas.onpointerdown = e => { drag = [e.clientX, e.clientY, e.button]; moved = 0; glCanvas.setPointerCapture(e.pointerId); };
    glCanvas.onpointerup = () => { if (drag?.[2] === 0 && moved < 4) cam.spin = !cam.spin; drag = null; };
    glCanvas.onpointercancel = () => { drag = null; };
    glCanvas.addEventListener('wheel', e => {
      e.preventDefault();
      cam.zoom = Math.max(40, Math.min(400, cam.zoom * Math.exp(-e.deltaY * 0.0012)));
    }, { passive: false });
    glCanvas.onpointermove = e => {
      if (!drag) return;
      moved += Math.abs(e.clientX - drag[0]) + Math.abs(e.clientY - drag[1]);
      if (moved >= 4 && drag[2] === 0) cam.spin = false;
      const dx = e.clientX - drag[0], dy = e.clientY - drag[1];
      if (drag[2] === 2) {
        // world units under one pixel at the camera's distance (its field of view is 35 degrees)
        const unit = 2 * (25000 / cam.zoom) * Math.tan(35 * Math.PI / 360) / glCanvas.clientHeight;
        cam.panX += dx * unit;
        cam.panY += dy * unit;
      } else {
        cam.yaw -= dx * 0.008;
        cam.pitch = Math.max(0.05, Math.min(1.55, cam.pitch + dy * 0.006));
      }
      drag = [e.clientX, e.clientY, drag[2]];
    };

    const GRID = 100, BW = 66, BH = 28, GAP = 6, TINTS = 7, TINT = [192, 38, 211], LEGEND = 44;
    let W, H, dpr, side, gx, gy, mw, cols, lx, ly;
    const resize = () => {
      dpr = devicePixelRatio || 1;
      W = Math.min(760, root.clientWidth - 32 || 760);
      const wide = W >= 620;
      mw = wide ? 280 : W;                            // microwave width
      cols = Math.max(1, Math.floor((mw + GAP) / (BW + GAP)));
      const micro = 36 + 74 + 14 + Math.ceil(ops.length / cols) * (BH + GAP);
      side = wide ? Math.min(W - mw - 20, 460) : W;
      gx = wide ? W - side : 0;
      gy = wide ? 36 : micro + 28;
      H = wide ? Math.max(micro, gy + side + 4) : gy + side + LEGEND;
      // beside the grid's bottom edge, or under it when stacked
      lx = wide ? 0 : gx;
      ly = wide ? gy + side - 19 : gy + side + 18;
      canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.height = H + 'px';
      wrap.style.width = W + 'px';
      glCanvas.style.left = gx + 'px'; glCanvas.style.top = gy + 'px';
      scene3d?.size(side);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    addEventListener('resize', resize);

    // what's been discovered after `count` steps of a part (rebuilt on seeks backwards)
    const depth = new Uint8Array(GRID * GRID), hits = new Uint16Array(GRID * GRID), par = new Int32Array(GRID * GRID);
    let sPhase = -1, sCount = 0, big = 0, maxD = 1, gen = 0;
    const setState = (phase, count) => {
      if (phase !== sPhase || count < sCount) { gen++; depth.fill(0); hits.fill(0); sPhase = phase; sCount = 0; big = 0; maxD = 1; }
      const P = parts[phase];
      for (; sCount < count; sCount++) {
        const n = Number(P.n[sCount]);
        if (P.hit[sCount]) { if (n < GRID * GRID) hits[n]++; continue; }
        if (n < GRID * GRID) { depth[n] = Math.min(255, P.d[sCount]); par[n] = Number(P.src[sCount]); } else big++;
        if (P.d[sCount] > maxD) maxD = P.d[sCount];
      }
    };

    let p = from, playing = true, last = performance.now(), raf = 0, lastLine = null, rest = 0;

    const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };

    // right-aligned at `right`, with the unlit segments faintly showing across the whole display
    const sevenSegments = (text, right, top, color, strength) => {
      const W = 19, H = 34, T = 4.5, PITCH = 26, half = H / 2;
      const lit = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcfgd'];
      const segment = {
        a: [1, 0, W - 2, T], g: [1, half - T / 2, W - 2, T], d: [1, H - T, W - 2, T],
        f: [0, 1, T, half - 1.5], b: [W - T, 1, T, half - 1.5], e: [0, half + 0.5, T, half - 1.5], c: [W - T, half + 0.5, T, half - 1.5],
      };
      const bar = (x, y, w, h) => {    // a hexagon: a bar with pointed ends
        const flat = w > h, tip = (flat ? h : w) / 2;
        const points = flat
          ? [[x, y + tip], [x + tip, y], [x + w - tip, y], [x + w, y + tip], [x + w - tip, y + h], [x + tip, y + h]]
          : [[x + tip, y], [x + w, y + tip], [x + w, y + h - tip], [x + tip, y + h], [x, y + h - tip], [x, y + tip]];
        ctx.beginPath();
        points.forEach(([px, py]) => ctx.lineTo(px, py));
        ctx.fill();
      };
      ctx.save();
      ctx.fillStyle = color;
      ctx.transform(1, 0, -0.08, 1, 0.08 * (top + H), 0);    // the usual slight slant
      for (let place = 0; place < 5; place++) {
        const on = lit[text[text.length - 1 - place]] ?? '', x = right - place * PITCH - W;
        for (const [name, [sx, sy, w, h]] of Object.entries(segment)) {
          ctx.globalAlpha = on.includes(name) ? strength : 0.07;
          bar(x + sx, top + sy, w, h);
        }
      }
      ctx.restore();
    };

    const draw = dt => {
      const { mode } = day5View, flat = mode === 'flat';
      for (const [m, b] of buttons) {
        const on = String(m === mode);
        if (b.getAttribute('aria-pressed') !== on) { b.setAttribute('aria-pressed', on); b.style.borderColor = on === 'true' ? 'var(--accent)' : ''; }
      }
      // side by side, each view zooms on its own with the wheel, so there's no one value to slide
      const side2 = root.parentElement.classList.contains('side');
      for (const [prop, l, input] of sliders) {
        l.style.display = flat || (side2 && prop === 'zoom') ? 'none' : '';
        input.value = prop === 'zoom' ? cam.zoom : day5View[prop];
      }
      // not `hidden`: the site's canvas rule overrides it, which left the last 3D frame over the flat grid
      glCanvas.style.display = flat ? 'none' : 'block';
      if (!flat && !window.THREE) day5LoadThree();
      const g = Math.min(to - 1, Math.floor(p)), ph = g < n1 ? 0 : 1, li = g - (ph ? n1 : 0), P = parts[ph];
      setState(ph, li + 1);
      const col = { text: css('--text'), muted: css('--muted'), line: css('--line'), a: css('--accent'), a2: css('--accent-2') };
      const pc = ph ? col.a2 : col.a;
      const hit = P.hit[li], amber = '#e8a33d';
      const press = 1 - (p - g);                     // 1 right after the press, fading to 0
      // everything that describes the press in progress fades away once there are no more
      rest = p >= to ? rest + dt : 0;
      const live = Math.max(0, 1 - rest * 2);
      ctx.clearRect(0, 0, W, H);
      ctx.textBaseline = 'alphabetic';

      // header
      ctx.textAlign = 'left'; ctx.font = mono(15, 600); ctx.fillStyle = pc;
      ctx.fillText(`sum  ${fmt(P.sum[li])}`, 0, 18);
      ctx.font = mono(11); ctx.fillStyle = col.muted;
      ctx.fillText(`part ${ph + 1} · ${ph ? 'up to four digits' : 'at most three presses'} · ${fmt(P.found[li])} numbers`, 0, 33);

      // the screen, then the operations. It's a calculator LCD in both themes: grey on a light page,
      // backlit on a dark one. Five digits wide is plenty, as no value needs more than four.
      const sy = 44, sw = Math.min(mw, 210), light = parseInt(css('--panel').slice(1, 3), 16) > 128;
      const lcd = light ? { back: '#aab29c', ink: '#161c11', hit: '#161c11' } : { back: '#1d2a21', ink: '#b9e4b0', hit: amber };
      ctx.fillStyle = lcd.back; rr(0, sy, sw, 66, 8); ctx.fill();
      ctx.strokeStyle = col.line; ctx.lineWidth = 1; rr(0.5, sy + 0.5, sw - 1, 65, 8); ctx.stroke();
      ctx.globalAlpha = live;
      ctx.textAlign = 'left'; ctx.font = mono(11); ctx.fillStyle = lcd.ink;
      ctx.fillText(`was ${P.src[li]}`, 10, sy + 18);
      ctx.textAlign = 'right';
      ctx.fillText(`press ${P.d[li]}`, sw - 10, sy + 18);
      ctx.textAlign = 'center'; ctx.font = mono(11, 600); ctx.fillStyle = hit ? lcd.hit : lcd.ink;
      // flags a hit the way a calculator would, in inverse video
      if (hit) {
        ctx.fillRect(sw / 2 - 36, sy + 7, 72, 15);
        ctx.fillStyle = lcd.back;
      }
      ctx.fillText(hit ? 'CACHE HIT' : 'NEW', sw / 2, sy + 18);
      ctx.textAlign = 'right';
      ctx.globalAlpha = 1;
      sevenSegments(P.n[li], sw - 12, sy + 26, lcd.ink, hit && live ? 0.5 : 1);
      const by = sy + 66 + 14;
      ctx.textAlign = 'center'; ctx.font = mono(12);
      ops.forEach((o, i) => {
        const x = (i % cols) * (BW + GAP), y = by + Math.floor(i / cols) * (BH + GAP), on = i === P.k[li];
        ctx.fillStyle = col.line; rr(x, y, BW, BH, 6); ctx.fill();
        if (on && hit) { ctx.globalAlpha = live; ctx.strokeStyle = amber; ctx.lineWidth = 2; rr(x + 1, y + 1, BW - 2, BH - 2, 5); ctx.stroke(); ctx.globalAlpha = 1; }
        else if (on) { ctx.globalAlpha = (0.35 + 0.65 * press) * live; ctx.fillStyle = pc; rr(x, y, BW, BH, 6); ctx.fill(); ctx.globalAlpha = 1; }
        ctx.fillStyle = on && !hit && press > 0.5 ? '#fff' : col.text;
        ctx.fillText(label(o), x + BW / 2, y + BH / 2 + 4);
      });

      // one cell per value
      const G = P.grid, cs = side / G;
      if (flat) { ctx.fillStyle = col.line; ctx.globalAlpha = 0.35; ctx.fillRect(gx, gy, side, side); ctx.globalAlpha = 1; }
      const dot = cs > 6 ? cs - 1 : Math.max(cs, 2.5), off = (cs - dot) / 2;
      ctx.fillStyle = pc;
      const base = ctx.fillStyle.match(/\w\w/g).map(x => parseInt(x, 16));    // the canvas normalizes to #rrggbb
      // hue for cache hits, then lightness for distance: dark near the start, light far from it
      const hued = i => base.map((c, j) => c + (TINT[j] - c) * i / (TINTS - 1));
      const hex = rgb => rgb.reduce((out, c) => out + Math.round(c).toString(16).padStart(2, '0'), '#');
      const tint = i => hex(hued(i));
      const onLight = parseInt(css('--panel').slice(1, 3), 16) > 128;
      const shade = (i, d, top = flat ? maxD : P.maxDepth) => {
        const k = top > 1 ? (d - 1) / (top - 1) : 0;
        // on a light page the whole ramp sits lower, so its light end still stands out
        const toward = k < 0.5 ? 0 : 255;
        const much = k < 0.5 ? (0.5 - k) * (onLight ? 0.44 : 0.68) : (k - 0.5) * (onLight ? 0.65 : 1.2);
        return hex(hued(i).map(c => c + (toward - c) * much));
      };
      const tintOf = h => h ? Math.max(1, Math.round((TINTS - 1) * Math.log1p(h) / Math.log1p(P.maxHits))) : 0;
      const cells = {};
      for (let v = 0; flat && v < depth.length; v++) if (depth[v]) (cells[depth[v] * TINTS + tintOf(hits[v])] ??= []).push(v);
      for (const key in cells) {
        ctx.fillStyle = shade(key % TINTS, Math.floor(key / TINTS));
        ctx.beginPath();
        for (const v of cells[key]) ctx.rect(gx + (v % G) * cs + off, gy + Math.floor(v / G) * cs + off, dot, dot);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // legend: strength is distance, hue is cache hits
      const key = (y, title, lo, hi, color, alpha) => {
        ctx.font = mono(11); ctx.fillStyle = col.muted;
        ctx.textAlign = 'left'; ctx.fillText(title, lx, y);
        const x = lx + 130;
        ctx.textAlign = 'right'; ctx.fillText(lo, x - 6, y);
        for (let i = 0; i < TINTS; i++) { ctx.globalAlpha = alpha(i); ctx.fillStyle = color(i); ctx.fillRect(x + i * 14, y - 9, 12, 10); }
        ctx.globalAlpha = 1; ctx.fillStyle = col.muted;
        ctx.textAlign = 'left'; ctx.fillText(hi, x + TINTS * 14 + 4, y);
      };
      const top = flat ? maxD : P.maxDepth;
      key(ly, 'operations', '1', String(top), i => shade(0, 1 + i * (top - 1) / (TINTS - 1)), () => 1);
      key(ly + 18, 'cache hits', '0', String(P.maxHits), tint, () => 1);
      const nn = Number(P.n[li]);
      if (flat && nn < G * G) {
        const cx = gx + (nn % G + 0.5) * cs, cy = gy + (Math.floor(nn / G) + 0.5) * cs, x = Math.max(4, cs / 2 - 1);
        ctx.lineWidth = 2; ctx.beginPath(); ctx.globalAlpha = live;
        if (hit) { ctx.strokeStyle = amber; ctx.moveTo(cx - x, cy - x); ctx.lineTo(cx + x, cy + x); ctx.moveTo(cx + x, cy - x); ctx.lineTo(cx - x, cy + x); }
        else { ctx.strokeStyle = col.text; ctx.arc(cx, cy, x + 1 + 8 * press, 0, 7); }
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.textAlign = 'left'; ctx.font = mono(11); ctx.fillStyle = col.muted;
      ctx.fillText(`values 0–${fmt(G * G - 1)}, ${flat ? 'left to right' : 'drag to rotate'}${big ? ` · ${fmt(big)} more above` : ''}`, gx, gy - 8);
      if (!flat && window.THREE) {
        if (!scene3d) {
          try { scene3d = day5Scene(glCanvas); scene3d.size(side); }
          catch { day5View.mode = 'flat'; return; }    // no WebGL here: the flat grid still works
        }
        const theme = { ...col, bg: css('--panel'), pc };
        scene3d.draw({ mode, gen, G, depth, hits, par, col: theme, shade, tintOf, maxDepth: P.maxDepth, at: nn, from: Number(P.src[li]), hit, amber, press, live, dt, cam });
      }

      onPos(g - from + 1, to - from);
      const line = live ? P.line[li] : 0;
      if (line !== lastLine) { onLine(line); lastLine = line; }
    };

    const frame = now => {
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
      last = now;
      if (playing && p < to) p = Math.min(to, p + dt * speed());
      draw(dt);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return {
      stop: () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); scene3d?.dispose(); bar.remove(); },
      play: on => { playing = on; },
      seek: f => { p = from + f * (to - from); },
    };
  },
};
