// A road that runs into the distance, for the driving games: hills, bends, scenery, traffic, and simple vehicle handling.
// Distances are in road units: the road is 2000 wide and is built from pieces 200 long. x is -1 (left edge) to 1 (right edge).
const Road = (() => {
  const SEG = 200, HALF = 1000, VIEW = 150, BACK = 1100;
  const phone = matchMedia('(pointer: coarse) and (orientation: portrait) and (max-width: 760px)').matches;
  const W = phone ? 600 : 960, H = phone ? Arcade.fieldHeight(W, 700, 960, true) : 600;
  const HORIZON = H * (phone ? 0.36 : 0.4), DROP = H * (phone ? 0.86 : 0.9) - HORIZON; // DROP: how far below the horizon the player's wheels are
  const CAM = Math.max(950, DROP * 2 * HALF / (1.15 * W)), FOCAL = DROP * BACK / CAM;
  const any = l => l[Math.floor(Math.random() * l.length)], clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // --- pictures. The origin is the ground under the middle of the thing, and 1 is 100 road units.
  const box = (c, x, y, w, h, r, fill) => { c.fillStyle = fill; c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); c.fill(); };
  const ball = (c, x, y, r, fill, ry = r) => { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, r, ry, 0, 0, 7); c.fill(); };
  const poly = (c, fill, ...p) => { c.fillStyle = fill; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.fill(); };
  const text = (c, s, x, y, size, fill) => { c.fillStyle = fill; c.font = `700 ${size}px Futura, "Century Gothic", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x, y); };
  const shadow = (c, w) => ball(c, 0, 0, w, '#0000003d', w * 0.14);
  const rider = (c, coat, helmet) => { box(c, -0.72, -3.7, 1.44, 1.7, 0.5, coat); ball(c, 0, -4.2, 0.62, helmet); box(c, -0.45, -4.35, 0.9, 0.22, 0.1, '#ffffff80'); };
  const Art = {
    tree(c, t) { box(c, -0.45, -3, 0.9, 3, 0.1, '#7a4a2a'); ball(c, 0, -5.6, 2.9, t.c || '#2c8a4b', 3.3); ball(c, -0.8, -6.5, 1.4, '#ffffff22'); },
    pine(c, t) { box(c, -0.4, -2, 0.8, 2, 0.1, '#6b4128'); const g = t.c || '#1f6e48'; poly(c, g, -2.6, -1.6, 2.6, -1.6, 0, -6); poly(c, g, -2.1, -4, 2.1, -4, 0, -8); poly(c, g, -1.5, -6.3, 1.5, -6.3, 0, -9.6); },
    palm(c) { c.strokeStyle = '#8a5b34'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(0.9, -4, 0.2, -8); c.stroke(); c.strokeStyle = '#2f9e5a'; c.lineWidth = 0.75; c.lineCap = 'round'; for (const [x, y] of [[-3.4, -7], [-2.6, -9.6], [0.3, -10.8], [3, -9.6], [3.8, -7]]) { c.beginPath(); c.moveTo(0.2, -8); c.quadraticCurveTo(x * 0.6, y - 1, x, y + 0.6); c.stroke(); } },
    bush(c, t) { ball(c, -0.9, -0.7, 1.1, t.c || '#3a9b52', 0.9); ball(c, 0.8, -0.8, 1.3, t.c || '#3a9b52', 1.1); },
    cactus(c) { for (const [x, y, w, h] of [[-0.5, -5, 1, 5], [-1.9, -3.6, 0.7, 1.7], [-1.9, -2.4, 1.8, 0.7], [1.2, -4.2, 0.7, 1.9], [0.2, -3, 1.7, 0.7]]) box(c, x, y, w, h, 0.35, '#2f8a57'); },
    rock(c) { poly(c, '#8b8f9a', -1.9, 0, -1.4, -1.5, -0.2, -2.1, 1.3, -1.5, 1.9, 0); poly(c, '#abb0bb', -1.4, -1.5, -0.2, -2.1, 0.2, -1.1, -0.9, -0.8); },
    house(c, t) { box(c, -4, -5, 8, 5, 0, t.c || '#f3d9a4'); poly(c, t.r || '#b5482f', -4.8, -5, 4.8, -5, 2.6, -8.4, -2.6, -8.4); box(c, -0.9, -3.2, 1.8, 3.2, 0.1, t.on ? '#27c46b' : '#6b3f2a'); for (const x of [-3.1, 1.6]) box(c, x, -3.8, 1.5, 1.5, 0.1, '#bfe4f5'); if (t.on) { ball(c, 0, -11.4, 1.7, '#27c46b'); text(c, '!', 0, -11.3, 2.6, '#fff'); poly(c, '#27c46b', -0.8, -10, 0.8, -10, 0, -8.9); } },
    tower(c, t) { const h = t.h || 14; box(c, -3.4, -h, 6.8, h, 0.2, t.c || '#7d8fb3'); for (let y = -h + 1.2; y < -2.5; y += 2.2) for (const x of [-2.5, -0.7, 1.1]) box(c, x, y, 1.3, 1.2, 0, '#ffffff8c'); },
    lamp(c) { box(c, -0.14, -8, 0.28, 8, 0, '#4d5566'); box(c, -0.1, -8.1, 2, 0.35, 0.1, '#4d5566'); ball(c, 1.6, -7.7, 0.45, '#ffe9a0'); },
    sign(c, t) { box(c, -0.15, -4, 0.3, 4, 0, '#5b6272'); if (t.round) { ball(c, 0, -5, 1.6, '#d9232e'); ball(c, 0, -5, 1.2, '#fff'); text(c, t.text, 0, -4.9, 1.3, '#111'); } else { box(c, -(t.w || 2.6) / 2, -6.2, t.w || 2.6, 2.4, 0.25, t.c || '#1d62c9'); text(c, t.text, 0, -4.95, 1.4, '#fff'); } },
    arrow(c, t) { box(c, -0.15, -3, 0.3, 3, 0, '#5b6272'); box(c, -1.7, -4.8, 3.4, 2.4, 0.2, '#ffd23f'); const d = t.dir; c.strokeStyle = '#1d1d26'; c.lineWidth = 0.5; c.beginPath(); for (const x of [-0.7, 0.5]) { c.moveTo(x * d - 0.3 * d, -4.4); c.lineTo(x * d + 0.4 * d, -3.6); c.lineTo(x * d - 0.3 * d, -2.8); } c.stroke(); },
    arch(c, t) { for (const x of [-11.6, 10.8]) box(c, x, -9, 0.8, 9, 0, '#f4f4f8'); box(c, -11.6, -11, 23.2, 2.6, 0.3, t.c || '#e8433f'); text(c, t.text, 0, -9.6, 1.9, '#fff'); },
    stop(c, t) { box(c, -2.6, -4.6, 0.25, 4.6, 0, '#4d5566'); box(c, 2.35, -4.6, 0.25, 4.6, 0, '#4d5566'); box(c, -2.7, -4, 5.4, 3.2, 0, '#bfe4f566'); box(c, -3, -5, 6, 0.6, 0.2, '#1d62c9'); for (let i = 0; i < (t.people || 0); i++) { const x = -2 + i % 4 * 1.25, y = i > 3 ? -0.5 : 0; ball(c, x, y - 2.5, 0.42, ['#8a5a3c', '#f0c39a', '#c68a5e'][i % 3]); box(c, x - 0.42, y - 2.1, 0.84, 2.1, 0.3, ['#e8433f', '#ffb01f', '#8a4fd6', '#19a974'][i % 4]); } },
    cone(c) { box(c, -0.8, -0.3, 1.6, 0.3, 0.1, '#c9430e'); poly(c, '#ff7a26', -0.55, -0.3, 0.55, -0.3, 0.12, -2, -0.12, -2); poly(c, '#fff', -0.38, -0.9, 0.38, -0.9, 0.27, -1.3, -0.27, -1.3); },
    hole(c) { ball(c, 0, 0, 1.7, '#23252e', 0.32); },
    car(c, t) { shadow(c, 2.2); for (const x of [-1.8, 1.05]) box(c, x, -0.75, 0.75, 0.75, 0.15, '#16171d'); poly(c, t.c2 || '#20304a', -1.45, -1.7, 1.45, -1.7, 1.1, -2.85, -1.1, -2.85); box(c, -1.95, -1.8, 3.9, 1.4, 0.35, t.c); poly(c, '#bfe4f5', -1.15, -1.8, 1.15, -1.8, 0.92, -2.6, -0.92, -2.6); box(c, -1.25, -3, 2.5, 0.35, 0.15, t.c); for (const x of [-1.8, 1.1]) box(c, x, -1.45, 0.7, 0.42, 0.1, t.brake ? '#ff2d2d' : '#b3202c'); box(c, -0.6, -1.05, 1.2, 0.42, 0.06, '#fff'); },
    van(c, t) { shadow(c, 2.4); for (const x of [-1.9, 1.15]) box(c, x, -0.75, 0.75, 0.75, 0.15, '#16171d'); box(c, -2.1, -4.4, 4.2, 4, 0.3, t.c); box(c, -1.6, -3.9, 3.2, 1.2, 0.15, '#bfe4f5'); box(c, -0.05, -2.5, 0.1, 2, 0, '#00000040'); for (const x of [-1.95, 1.4]) box(c, x, -1.8, 0.55, 0.7, 0.1, t.brake ? '#ff2d2d' : '#b3202c'); },
    lorry(c, t) { shadow(c, 2.9); for (const x of [-2.3, 1.4]) box(c, x, -0.85, 0.9, 0.85, 0.15, '#16171d'); box(c, -2.5, -6.4, 5, 5.8, 0.15, t.c); box(c, -2.1, -6, 4.2, 4.6, 0.1, '#ffffff38'); box(c, -0.06, -6, 0.12, 4.6, 0, '#00000040'); for (const x of [-2.35, 1.65]) box(c, x, -1.2, 0.7, 0.4, 0.08, '#ff4d4d'); },
    bus(c, t) { shadow(c, 3); for (const x of [-2.3, 1.4]) box(c, x, -0.8, 0.9, 0.8, 0.15, '#16171d'); box(c, -2.6, -6.2, 5.2, 5.7, 0.4, t.c || '#e8433f'); box(c, -2.1, -5.4, 4.2, 1.9, 0.2, '#bfe4f5'); box(c, -1.5, -6, 3, 0.45, 0.1, '#1c1f2b'); box(c, -2.6, -3.1, 5.2, 0.4, 0, '#fff'); for (const x of [-2.4, 1.75]) box(c, x, -2.1, 0.65, 0.8, 0.12, t.brake ? '#ff2d2d' : '#9c1b26'); box(c, -0.7, -1.4, 1.4, 0.5, 0.05, '#fff'); if (t.doors) box(c, -3.05, -3.6, 0.45, 2.8, 0.1, '#bfe4f5'); },
    truck(c, t) { shadow(c, 3); for (const x of [-2.35, 1.4]) box(c, x, -0.95, 0.95, 0.95, 0.15, '#16171d'); box(c, -1.5, -4, 3, 2.4, 0.2, '#1a56b8'); box(c, -1.1, -3.6, 2.2, 1, 0.1, '#bfe4f5'); box(c, -2.6, -1.9, 5.2, 0.9, 0.1, '#5b6272'); for (const x of [-2.4, 1.75]) box(c, x, -1.6, 0.65, 0.35, 0.08, t.brake ? '#ff2d2d' : '#9c1b26'); c.save(); c.translate(0, -1.9); c.rotate((t.sway || 0) * 0.16); for (let i = 0; i < t.crates; i++) { const x = (i % 2 ? 0.05 : -2.15) + (t.sway || 0) * Math.floor(i / 2) * 0.3, y = -1.75 - Math.floor(i / 2) * 1.75; box(c, x, y, 2.1, 1.7, 0.1, '#c98d4b'); c.strokeStyle = '#8a5a26'; c.lineWidth = 0.16; c.strokeRect(x + 0.18, y + 0.18, 1.74, 1.34); c.beginPath(); c.moveTo(x + 0.2, y + 1.5); c.lineTo(x + 1.9, y + 0.2); c.stroke(); } c.restore(); },
    bike(c, t) { shadow(c, 1); box(c, -0.32, -1.7, 0.64, 1.7, 0.3, '#16171d'); box(c, -0.75, -2.4, 1.5, 1.1, 0.35, t.c); box(c, -0.4, -2.2, 0.8, 0.35, 0.1, t.brake ? '#ff2d2d' : '#b3202c'); box(c, -1.55, -2.85, 3.1, 0.22, 0.1, '#30343f'); for (const x of [-1.6, 1.25]) ball(c, x + 0.18, -3.2, 0.3, '#30343f'); box(c, -1.05, -2, 0.5, 1.2, 0.25, '#30343f'); box(c, 0.55, -2, 0.5, 1.2, 0.25, '#30343f'); rider(c, t.coat || '#20222c', t.helmet || t.c); },
    scooter(c, t) { shadow(c, 1); box(c, -0.28, -1.2, 0.56, 1.2, 0.25, '#16171d'); box(c, -0.85, -2.3, 1.7, 1.5, 0.5, t.c); box(c, -0.4, -1.9, 0.8, 0.32, 0.1, t.brake ? '#ff2d2d' : '#b3202c'); box(c, -1.4, -2.9, 2.8, 0.2, 0.1, '#30343f'); rider(c, t.coat || '#ffb01f', t.helmet || '#fff'); box(c, -0.95, -3.6, 1.9, 1.6, 0.15, '#c98d4b'); box(c, -0.12, -3.6, 0.24, 1.6, 0, '#e9c48d'); },
    boat(c, t) { ball(c, 0, 0.1, 2.9, '#ffffff80', 0.5); poly(c, '#fff', -2.1, -1.5, 2.1, -1.5, 1.5, 0, -1.5, 0); poly(c, t.c, -2.1, -1.5, 2.1, -1.5, 1.9, -0.95, -1.9, -0.95); box(c, -1.2, -2.7, 2.4, 1.3, 0.2, '#fff'); box(c, -1, -2.5, 2, 0.8, 0.1, '#bfe4f5'); box(c, -0.45, -1.5, 0.9, 1.7, 0.15, '#30343f'); },
    buoy(c, t) { ball(c, 0, 0, 1.2, '#ffffff70', 0.25); poly(c, t.c, -0.9, 0, 0.9, 0, 0.35, -2.6, -0.35, -2.6); box(c, -0.62, -1.5, 1.24, 0.5, 0, '#fff'); ball(c, 0, -3, 0.45, '#ffe04a'); },
    log(c) { box(c, -3, -0.9, 6, 0.9, 0.4, '#7a4a2a'); ball(c, 2.7, -0.45, 0.42, '#d0a06d'); },
    parcel(c) { box(c, -0.7, -1.2, 1.4, 1.2, 0.1, '#c98d4b'); box(c, -0.1, -1.2, 0.2, 1.2, 0, '#e9c48d'); },
  };

  function create(theme) {
    const segs = []; let turned = 0, marks = [];
    const y = i => i <= 0 ? 0 : segs[Math.min(i, segs.length) - 1].y; // height at the start of piece i
    const add = (curve, height) => segs.push({ curve, y: height, things: [] });
    // A stretch of road that eases into a bend and a hill and out again.
    function stretch(len, curve = 0, hill = 0) {
      const from = y(segs.length), third = len / 3;
      for (let i = 0; i < len; i++) { const e = i < third ? (i / third) ** 2 : i > len - third ? ((len - i) / third) ** 2 : 1; add(curve * e, from + hill * (0.5 - Math.cos((i + 1) / len * Math.PI) / 2)); }
    }
    function wander(count, bend = 4, hills = 1) { // random road for at least count pieces
      const goal = segs.length + count;
      while (segs.length < goal) { const up = y(segs.length) > 2600 ? -1 : y(segs.length) < -2600 ? 1 : any([-1, 1]); stretch(30 + Math.floor(Math.random() * 60), Math.random() < 0.3 ? 0 : any([-1, 1]) * bend * (0.4 + Math.random() * 0.6), Math.random() < 0.35 ? 0 : up * hills * (500 + Math.random() * 1500)); }
    }
    const at = z => segs[clamp(Math.floor(z / SEG), 0, segs.length - 1)];
    const height = z => { const i = Math.floor(z / SEG), f = z / SEG - i; return y(i) * (1 - f) + y(i + 1) * f; };
    const put = (z, x, kind, more = {}) => { const t = { z, x, kind, ...more }; at(z).things.push(t); return t; };
    const remove = t => { const l = at(t.z).things, i = l.indexOf(t); if (i >= 0) l.splice(i, 1); };
    // Fills the roadside. kinds: [name, options] pairs picked at random.
    function dress(from, to, kinds, every = 3) { for (let i = Math.max(0, from); i < Math.min(to, segs.length); i += every) for (const s of [-1, 1]) if (Math.random() < 0.7) { const [k, m = {}, far = 1.5] = any(kinds); put((i + Math.random()) * SEG, s * (far + Math.random() * 2.6), k, typeof m === 'function' ? m() : m); } }

    // Moves a vehicle. p: {z, x, v, steer}. c: {left, right, gas, brake}. k: handling numbers.
    function drive(p, dt, c, k) {
      const pace = p.v / k.max; p.steer += ((c.right ? 1 : 0) - (c.left ? 1 : 0) - p.steer) * Math.min(1, dt * (k.quick || 8));
      p.x = clamp(p.x + (p.steer * k.turn * Math.min(1, pace * 1.8) - at(p.z).curve * pace * pace * (k.pull ?? 0.22)) * dt, -(k.edge || 1.7), k.edge || 1.7);
      p.v += (c.brake ? -k.brake : c.gas ? k.gas * (1 - pace * 0.55) : -k.coast) * dt; if (Math.abs(p.x) > 1.02 && p.v > k.max * 0.35 && k.rough !== 0) p.v -= (k.rough || k.max * 0.9) * dt;
      p.v = clamp(p.v, 0, k.max); p.z += p.v * dt; turned += at(p.z).curve * p.v * dt / 9000;
    }
    const touching = (p, t, wide, long) => Math.abs(t.z - p.z) < long && Math.abs(t.x - p.x) * HALF < wide;

    // view: {z, x}. movers: things that aren't fixed to the road, [{z, x, kind, …}]. me: {kind, …} drawn at the player's place.
    function draw(c, view, movers = [], me = null) {
      const camZ = view.z - BACK, base = Math.floor(camZ / SEG), camX = view.x * HALF * 0.82, camY = height(Math.max(0, view.z)) + CAM, T = theme;
      c.fillStyle = T.sky; c.fillRect(0, 0, W, H);
      if (T.sun) ball(c, W * 0.76 - turned * 40 % W, HORIZON * 0.42, 34, T.sun);
      const lift = clamp((height(view.z + 6000) - height(Math.max(0, view.z))) * 0.02, -30, 30);
      (T.hills || []).forEach(([color, tall, wide, speed, square], n) => { // far-off hills or rooftops, sliding as the road bends
        c.fillStyle = color; const off = ((turned * speed) % wide + wide) % wide; c.beginPath(); c.moveTo(0, H);
        for (let x = -off - wide; x < W + wide; x += wide) { const top = HORIZON + 14 + lift - tall; if (square) { for (const [a, h] of [[0, 0.6], [0.22, 1], [0.45, 0.45], [0.7, 0.8]]) { c.lineTo(x + a * wide, HORIZON + 14 + lift - tall * h); c.lineTo(x + (a + 0.22) * wide, HORIZON + 14 + lift - tall * h); } } else c.quadraticCurveTo(x + wide * 0.5, top - tall * (0.6 + n * 0.1), x + wide, HORIZON + 14 + lift - tall * 0.25); }
        c.lineTo(W, H); c.fill();
      });
      c.fillStyle = T.grass[0]; c.fillRect(0, HORIZON + 14 + Math.max(0, lift), W, H);
      // Bend offsets, measured so the road is straight ahead where the player is.
      const n0 = Math.max(0, base), bend = new Float32Array(VIEW + 2), mine = Math.max(0, Math.floor(view.z / SEG) - n0); let dx = 0, x = 0;
      for (let n = 0; n <= VIEW; n++) { bend[n] = x; x += dx; dx += segs[n0 + n]?.curve || 0; } bend[VIEW + 1] = x; const zero = bend[mine], slope = (bend[mine + 1] - zero); for (let n = 0; n <= VIEW + 1; n++) bend[n] -= zero + slope * (n - mine);
      const project = i => { const n = i - n0, zc = Math.max(70, i * SEG - camZ), s = FOCAL / zc; return { x: W / 2 + (bend[n] - camX) * s, y: HORIZON + (camY - y(i)) * s, s }; };
      let maxY = H; const shown = []; let a = project(n0);
      for (let n = 0; n < VIEW && n0 + n < segs.length; n++) {
        const i = n0 + n, g = segs[i], b = project(i + 1), hidden = b.y >= maxY || b.y >= a.y; shown.push([g, a, b, maxY]);
        if (!hidden) {
          const low = Math.min(maxY + 1, a.y + 1), alt = Math.floor(i / 3) % 2, wa = HALF * a.s, wb = HALF * b.s; c.fillStyle = T.grass[alt]; c.fillRect(0, b.y, W, maxY - b.y + 1);
          const strip = (l, r, color) => { c.fillStyle = color; c.beginPath(); c.moveTo(a.x + l * wa, low); c.lineTo(a.x + r * wa, low); c.lineTo(b.x + r * wb, b.y); c.lineTo(b.x + l * wb, b.y); c.fill(); };
          if (T.rails) { strip(-0.62, 0.62, T.road[0]); if (i % 2) strip(-0.42, 0.42, T.kerb[0]); strip(-0.29, -0.23, T.line); strip(0.23, 0.29, T.line); }
          else { strip(-1.1, 1.1, T.kerb[alt]); strip(-1, 1, T.road[alt]); if (T.line && alt) for (const l of T.lanes || [-0.333, 0.333]) strip(l - 0.012, l + 0.012, T.line); }
          if (T.water && (i * 7) % 5 < 2) { const l = ((i * 37) % 17) / 10 - 0.9; strip(l, l + 0.14, '#ffffff50'); }
          if (g.mark) strip(...g.mark);
          maxY = b.y;
        }
        a = b;
      }
      const lists = shown.map(([g]) => g.things.length ? g.things.slice() : []); for (const m of movers) { const n = Math.floor(m.z / SEG) - n0; if (n >= 0 && n < lists.length) lists[n].push(m); }
      const meAt = me ? Math.floor(view.z / SEG) - n0 : -1;
      for (let n = shown.length - 1; n >= 0; n--) {
        const [, p, q, clip] = shown[n], list = lists[n]; if (list.length > 1) list.sort((m, k) => k.z - m.z);
        const one = (t, z, px) => {
          const f = z / SEG - (n0 + n), s = FOCAL / Math.max(70, z - camZ), road = (p.x - W / 2) / p.s * (1 - f) + (q.x - W / 2) / q.s * f, sx = W / 2 + (road + px * HALF) * s, sy = HORIZON + (camY - height(z)) * s, u = s * 100;
          if (u < 0.25 || sx < -u * 14 || sx > W + u * 14) return; c.save(); if (sy > clip + 1) { c.beginPath(); c.rect(0, 0, W, clip); c.clip(); }
          c.translate(sx, sy - (t.up || 0) * u); c.scale(u, u); if (t.lean) c.rotate(t.lean); Art[t.kind](c, t); c.restore();
        };
        let drawn = n !== meAt; for (const t of list) { if (!drawn && t.z < view.z) { one(me, view.z, view.x); drawn = true; } one(t, t.z, t.x); } if (!drawn) one(me, view.z, view.x);
      }
    }
    return { theme, segs, stretch, wander, dress, put, remove, at, height, drive, touching, draw, get length() { return segs.length * SEG; } };
  }

  const KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS'];
  const input = held => ({ left: held.has('ArrowLeft') || held.has('KeyA'), right: held.has('ArrowRight') || held.has('KeyD'), gas: held.has('ArrowUp') || held.has('KeyW'), brake: held.has('ArrowDown') || held.has('KeyS') });
  const PAD = { steer: [['←', 'ArrowLeft', 'Steer left'], ['→', 'ArrowRight', 'Steer right']], brake: ['Brake', 'ArrowDown'], go: ['Go', 'ArrowUp'] };
  const THEMES = {
    country: { sky: '#9adcf7', sun: '#fff3b0', hills: [['#7fc3a4', 60, 420, 40], ['#5aa984', 34, 300, 70]], grass: ['#74c365', '#6bb95d'], road: ['#5d6270', '#646a79'], kerb: ['#e8433f', '#ffffff'], line: '#ffffff' },
    dusk: { sky: '#ff9e7d', sun: '#ffe08a', hills: [['#c26a8c', 70, 420, 40], ['#7d4a86', 40, 300, 70]], grass: ['#5a5f8f', '#545986'], road: ['#3f4056', '#454660'], kerb: ['#ffd23f', '#3f4056'], line: '#ffe9a8' },
    town: { sky: '#bfe8f7', hills: [['#9fb6cf', 90, 380, 40, true], ['#7e97b5', 50, 300, 70, true]], grass: ['#a9cf8f', '#a1c787'], road: ['#666b78', '#6c7180'], kerb: ['#d8dbe3', '#c6cad4'], line: '#ffffff' },
    desert: { sky: '#ffd9a1', sun: '#fff6d6', hills: [['#d99a63', 70, 460, 40], ['#c27d4a', 40, 340, 70]], grass: ['#efc17f', '#e9ba77'], road: ['#6d6158', '#74685e'], kerb: ['#fff', '#c9583a'], line: '#ffffff' },
    river: { sky: '#a8e3f7', sun: '#fff3b0', hills: [['#79bd97', 60, 420, 40], ['#4f9c78', 36, 300, 70]], grass: ['#69b866', '#61ae5e'], road: ['#2f8fd0', '#338fce'], kerb: ['#e8d29a', '#e0c98f'], water: true },
    rail: { sky: '#b6e3f2', sun: '#fff3b0', hills: [['#8cc3a0', 60, 420, 40], ['#5f9f7c', 36, 300, 70]], grass: ['#83bd6c', '#7bb565'], road: ['#a59b8d'], kerb: ['#6d4c35'], line: '#dfe4ec', rails: true },
  };
  // Words across the top of the view. notes: [{text, left}]
  function banner(c, note) { if (!note || note.left <= 0) return; c.globalAlpha = Math.min(1, note.left * 2); c.font = '700 30px Futura, "Century Gothic", sans-serif'; const long = c.measureText(note.text).width, size = Math.min(30, 30 * (W - 64) / long), w = long * size / 30 + 40; box(c, W / 2 - w / 2, 18, w, 50, 25, '#15171ccc'); text(c, note.text, W / 2, 44, size, '#fff'); c.globalAlpha = 1; }
  function dial(c, v, limit) { box(c, W - 126, H - 74, 112, 58, 16, '#15171ccc'); text(c, Math.round(v), W - 84, H - 44, 32, limit && v > limit + 3 ? '#ff7a6b' : '#fff'); text(c, 'km/h', W - 38, H - 41, 14, '#c9cfdb'); }
  return { create, input, banner, dial, box, ball, text, poly, any, clamp, Art, KEYS, PAD, THEMES, SEG, HALF, W, H, phone, HORIZON };
})();
