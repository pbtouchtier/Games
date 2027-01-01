// The living scene at the top of the home page: the title is a stack of toy blocks, and characters from the games
// wander around it. Everything reacts to a tap. Sizes are in blocks: T is the width of one letter block in pixels.
const Home = (() => {
  const { Art, box, ball, poly } = Road, TAU = Math.PI * 2;
  const canvas = document.getElementById('scene'), c = canvas.getContext('2d');
  const rnd = (a, b) => a + Math.random() * (b - a), any = l => l[Math.floor(Math.random() * l.length)], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const FONT = 'Futura, "Century Gothic", "Avenir Next", "Trebuchet MS", sans-serif';

  // The sky follows the clock where you are.
  const SKIES = {
    dawn: { sky: '#ffd0b5', far: '#e7a79f', near: '#a98bb0', grass: '#86bf78', sun: '#fff2c9', cloud: '#fff1e6' },
    day: { sky: '#8bdaf8', far: '#8ed3b0', near: '#55b488', grass: '#7ccb63', sun: '#fff3b0', cloud: '#ffffff' },
    dusk: { sky: '#ff9b78', far: '#c56a8b', near: '#7c4a87', grass: '#5d8a63', sun: '#ffe08a', cloud: '#ffc3a6' },
    night: { sky: '#1b2352', far: '#2f3a7a', near: '#262f66', grass: '#2f6a5a', sun: '#fdf3cf', cloud: '#38437f', dark: true },
  };
  const skyAt = hour => SKIES[hour < 5 || hour >= 20 ? 'night' : hour < 8 ? 'dawn' : hour < 17 ? 'day' : 'dusk'];
  let F = Fest.current(), dress = F && Fest.show(F), S = F?.sky || skyAt(new Date().getHours()); // F: the festival being shown, if any

  const LETTERS = [['S', '#ffd23f'], ['M', '#e8433f'], ['A', '#2f80ed'], ['L', '#12a07f'], ['L', '#ff6fa5'], ['G', '#8b4fd6'], ['A', '#ff8a3d'], ['M', '#148f63'], ['E', '#ffd23f'], ['S', '#d9336f']];
  const NOTES = [523, 587, 659, 698, 784, 880, 988, 1047, 1175, 1319];
  const SIDE = [[0.62, 'mole'], [1.7, 'house', { c: '#f3d9a4', r: '#b5482f' }], [2.55, 'tree', {}], [3.3, 'mole'], [4.05, 'pine', {}], [4.95, 'house', { c: '#cfe3f0', r: '#2f6fb0' }], [5.8, 'bush', {}], [6.5, 'mole'], [7.3, 'tree', { c: '#3a9b52' }], [8.4, 'pine', {}], [9.4, 'house', { c: '#f6c9c0', r: '#7a3a5c' }]];

  let w = 0, h = 0, T = 60, x0 = 0, x1 = 0, ground = 0, top = 0, time = 0, still = false, seen = true, raf = 0, last = 0;
  let mouse = null, letters, moles, props, balloons, sparks, traffic, clouds, stars, bird, bee, plane, snake, nextHop = 4;

  function size() {
    const r = canvas.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    if (!r.width) return;
    w = r.width; h = r.height; canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); c.setTransform(d, 0, 0, d, 0, 0);
    T = Math.min(w * 0.16, h / 4.25, 140); x0 = (w - 5 * T) / 2; x1 = x0 + 5 * T; ground = h - T * 0.66; top = ground - 2 * T;
    moles = []; props = []; let nth = 0;
    for (const side of [-1, 1]) for (const [far, kind, more] of SIDE) {
      const x = side < 0 ? x0 - far * T * (w < 600 ? 0.5 : 1) : x1 + far * T * (w < 600 ? 0.5 : 1);
      if (x < -T || x > w + T || (w < 600 && far > 1)) continue;
      if (F && (w < 600 ? side < 0 : kind !== 'mole' && kind !== 'house')) props.push({ x, kind: 'fest', n: nth++ }); else if (kind === 'mole') moles.push({ x, up: 0, next: rnd(2, 7), stay: 0, dizzy: 0 }); else props.push({ x, kind, more, sway: rnd(0, 6) });
    }
    clouds = Array.from({ length: Math.ceil(w / 260) + 1 }, (_, i) => ({ x: i * 260 + rnd(0, 120), y: rnd(0.06, 0.36) * h, s: rnd(0.55, 1.1), v: rnd(5, 13) }));
    stars = Array.from({ length: Math.round(w / 14) }, () => [rnd(0, w), rnd(0, h * 0.6), rnd(0.7, 1.8), rnd(0, 6)]);
    if (still) draw();
  }

  function reset() {
    letters = LETTERS.map(([ch, color], i) => ({ ch, color, i, col: i % 5, row: i < 5 ? 0 : 1, y: -4 - (i < 5 ? 5 : 0) - (i * 7 % 5) * 1.1, v: 0, sq: 0, down: false, turn: 0 }));
    balloons = []; sparks = []; traffic = []; let x = w + T; // the road starts with a few vehicles already on it
    for (const kind of ['bus', 'scooter', 'car']) { traffic.push({ kind, x: x -= rnd(3.4, 4.6) * T, hop: 0, v: 0, color: any(CARS) }); }
    bird = { x: 2.5, y: -7, v: 0, dir: 1, jump: 2, wait: 2.4 };
    bee = { x: w * 0.8, y: h * 0.2, tilt: 0 }; plane = { x: -T * 9, wait: 3 }; snake = { s: 0, wait: 5 };
  }

  // --- the snake goes round the outside of the title
  const R = () => T * 0.12;
  const trail = () => { const r = R(); return [[-T * 5, ground - r], [x0 - r, ground - r], [x0 - r, top - r], [x1 + r, top - r], [x1 + r, ground - r], [w + T * 5, ground - r]]; };
  function lengths(p) { const l = [0]; for (let i = 1; i < p.length; i++) l.push(l[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return l; }
  function along(p, l, s) { let i = 1; while (i < l.length - 1 && l[i] < s) i++; const f = clamp((s - l[i - 1]) / (l[i] - l[i - 1]), 0, 1); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * f, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * f, Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0])]; }
  const LONG = 3.1;
  function onSnake(x) { if (snake.wait > 0) return false; const l = lengths(trail()), at = l[2] + (x - x0 + R()); return at < snake.s && at > snake.s - LONG * T; }

  function burst(x, y, colors, n = 14) { for (let i = 0; i < n; i++) { const a = rnd(0, TAU), v = rnd(1.5, 5) * T; sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2 * T, r: rnd(0.04, 0.1) * T, c: any(colors), left: rnd(0.5, 0.9) }); } }
  const hop = (l, v = 6.2) => { l.v = -v; l.y -= 0.01; };

  function step(dt) {
    time += dt; dress?.step(dt, w, h);
    for (const m of clouds) { m.x += m.v * dt; if (m.x > w + 120) m.x = -120; }
    // Title blocks: fall in, bounce, hop now and then. A block on top rides on the one below.
    for (const l of [...letters].reverse()) {
      l.v += 27 * dt; l.y += l.v * dt; l.turn *= Math.exp(-dt * 5);
      const under = l.row ? null : letters[l.i + 5], floor = under ? under.y : 0;
      if (l.y > floor) { l.y = floor; if (l.v > 2.5) { l.sq = Math.min(0.3, l.v * 0.02); l.v *= -0.32; } else l.v = under ? Math.min(0, under.v) : 0; l.down = true; }
      l.sq *= Math.exp(-dt * 9);
    }
    if ((nextHop -= dt) < 0) { nextHop = rnd(1.6, 3.4); hop(any(letters), rnd(3.4, 5.4)); }
    // The little runner trots along the top, even over the snake.
    if ((bird.wait -= dt) < 0) {
      bird.x += bird.dir * 1.15 * dt; if (bird.x > 4.75) bird.dir = -1; if (bird.x < 0.25) bird.dir = 1;
      bird.v += 24 * dt; bird.y += bird.v * dt;
      const l = letters[clamp(Math.floor(bird.x), 0, 4)], floor = l.y - (onSnake(x0 + bird.x * T) ? 0.24 : 0);
      bird.air = bird.y < floor - 0.02; if (bird.y >= floor) { bird.y = floor; bird.v = Math.min(0, l.v * 1.1); bird.air = false; }
      if ((bird.jump -= dt) < 0 && !bird.air) { bird.jump = rnd(1.1, 3); bird.v = -7; }
    }
    // The bee follows the pointer when there is one.
    const free = !mouse || time - mouse.at > 2.5, bx = free ? w * (0.5 + 0.42 * Math.sin(time * 0.43)) : mouse.x, by = free ? h * (0.24 + 0.13 * Math.sin(time * 0.97)) : mouse.y - T * 0.3, dx = (bx - bee.x) * Math.min(1, dt * 1.8);
    bee.x += dx; bee.y += (by - bee.y) * Math.min(1, dt * 1.8) + Math.sin(time * 9) * 0.25; bee.tilt = clamp(dx * 0.09, -0.4, 0.4); if (Math.abs(dx) > 0.15) bee.dir = Math.sign(dx);
    if (plane.wait > 0) plane.wait -= dt; else if ((plane.x += T * 1.5 * dt) > w + T * 7) plane = { x: -T * 1.5, wait: rnd(6, 12) };
    if (snake.wait > 0) snake.wait -= dt; else { snake.s += T * 2 * dt; const l = lengths(trail()); if (snake.s - LONG * T > l[5]) snake = { s: 0, wait: rnd(5, 10) }; }
    for (const m of moles) {
      m.dizzy = Math.max(0, m.dizzy - dt); if (m.stay > 0) { m.stay -= dt; if (m.stay <= 0) m.next = rnd(1.5, 5); } else if ((m.next -= dt) < 0) m.stay = rnd(1.2, 2.6);
      m.up += ((m.stay > 0 ? 1 : 0) - m.up) * Math.min(1, dt * 11);
    }
    if (balloons.length < (w < 600 ? 2 : 4) && Math.random() < dt * 0.55) balloons.push({ x: rnd(0.04, 0.96) * w, y: ground, v: rnd(0.45, 0.8), c: any(['#e8433f', '#ffd23f', '#8b4fd6', '#ff6fa5', '#12a07f']), s: rnd(0, 6), r: rnd(0.2, 0.28) });
    for (const b of balloons) { b.y -= b.v * T * dt; } balloons = balloons.filter(b => !b.gone && b.y > -T);
    for (const t of traffic) { t.x += T * 1.7 * dt; if (t.hop < 0 || t.v < 0) { t.v += 22 * dt; t.hop = Math.min(0, t.hop + t.v * dt); if (t.hop === 0) t.v = 0; } }
    traffic = traffic.filter(t => t.x < w + T * 3);
    const back = traffic.length ? Math.min(...traffic.map(t => t.x)) : w; if (back > T * 1.4 && Math.random() < dt * 1.4) traffic.push({ kind: any(['car', 'car', 'bus', 'scooter', 'truck']), x: -T * 2, hop: 0, v: 0, color: any(CARS.filter(k => k !== traffic.at(-1)?.color)) });
    for (const s of sparks) { s.vy += 14 * T * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.left -= dt; } sparks = sparks.filter(s => s.left > 0);
  }

  // --- pictures, all facing right with the origin on the ground
  const CARS = ['#e8433f', '#2f80ed', '#ffd23f', '#12a07f', '#ff6fa5'];
  const wheel = (x, r) => { ball(c, x, -r, r, '#0b0c10'); ball(c, x, -r, r * 0.45, '#c9cfdb'); c.save(); c.translate(x, -r); c.rotate(time * 9); box(c, -r * 0.42, -r * 0.09, r * 0.84, r * 0.18, 0, '#6b7282'); c.restore(); };
  const beam = (x, y) => { if (!S.dark) return; const g = c.createLinearGradient(x, 0, x + 130, 0); g.addColorStop(0, '#fff3b080'); g.addColorStop(1, '#fff3b000'); poly(c, g, x, y - 3, x + 130, y - 18, x + 130, y + 22, x, y + 3); };
  const RIDES = { // drawn at 100 to a block
    car(t) { beam(68, -26); box(c, -70, -44, 140, 32, 13, t.color); poly(c, t.color, -44, -42, -28, -72, 22, -72, 44, -42); poly(c, '#d5f0fb', -34, -44, -22, -66, -4, -66, -4, -44); poly(c, '#d5f0fb', 3, -44, 3, -66, 18, -66, 33, -44); box(c, 58, -38, 12, 9, 4, '#fff6cf'); box(c, -70, -38, 9, 9, 3, '#8e1420'); wheel(-40, 15); wheel(40, 15); },
    bus(t) { beam(98, -26); box(c, -102, -92, 204, 80, 13, t.color === '#ffd23f' ? '#e8433f' : t.color); for (let i = 0; i < 5; i++) box(c, -92 + i * 34, -80, 27, 27, 5, '#d5f0fb'); box(c, 79, -80, 19, 38, 5, '#d5f0fb'); box(c, -102, -43, 204, 7, 0, '#ffffffd0'); box(c, 90, -32, 12, 10, 4, '#fff6cf'); wheel(-58, 17); wheel(56, 17); },
    truck(t) { beam(96, -26); box(c, -98, -26, 194, 12, 3, '#5b6272'); for (const [x, y] of [[-94, -58], [-60, -58], [-26, -58], [-78, -90], [-44, -90]]) { box(c, x, y, 32, 32, 3, '#c98d4b'); box(c, x + 13, y, 6, 32, 0, '#e9c48d'); } box(c, 22, -76, 74, 58, 11, t.color); poly(c, '#d5f0fb', 54, -46, 54, -68, 78, -68, 90, -46); box(c, 86, -34, 11, 10, 4, '#fff6cf'); wheel(-64, 16); wheel(-28, 16); wheel(62, 16); },
    scooter(t) { beam(38, -48); box(c, -34, -36, 44, 16, 8, t.color); c.strokeStyle = t.color; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(4, -22); c.lineTo(26, -24); c.lineTo(36, -62); c.stroke(); box(c, -46, -74, 28, 30, 4, '#c98d4b'); box(c, -35, -74, 6, 30, 0, '#e9c48d'); box(c, -15, -78, 24, 42, 10, '#ffb01f'); c.strokeStyle = '#ffb01f'; c.lineWidth = 8; c.beginPath(); c.moveTo(2, -68); c.lineTo(30, -60); c.stroke(); ball(c, 0, -92, 15, '#f7f7fb'); box(c, 2, -97, 14, 9, 4, '#30343f'); wheel(-24, 13); wheel(32, 13); },
  };
  function drawBird() {
    if (bird.wait > 0) return; const u = T * 0.0135; c.save(); c.translate(x0 + bird.x * T, top + bird.y * T); c.scale(u * bird.dir, u);
    const run = bird.air ? 0.8 : Math.sin(time * 17); c.strokeStyle = '#0f4a58'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(-5, -10); c.lineTo(-5 + run * 8, -2); c.moveTo(5, -10); c.lineTo(5 - run * 8, -2); c.stroke();
    c.strokeStyle = '#c22f1b'; c.lineWidth = 5; c.beginPath(); c.moveTo(-12, -20); c.lineTo(-27, -22 + Math.sin(time * 13) * 4); c.stroke();
    box(c, -14, -41, 29, 33, 10, '#12788f'); ball(c, 7, -30, 5.5, '#fff'); ball(c, 9, -30, 2.6, '#2b1200'); poly(c, '#ffb01f', 14, -29, 24, -25, 14, -21); if (F?.hat) { c.translate(0, -41); Fest.santa(c); } c.restore();
  }
  function drawBee() {
    const u = T * 0.0088; c.save(); c.translate(bee.x, bee.y); c.scale(u * (bee.dir || 1), u); c.rotate(bee.tilt * (bee.dir || 1) - 0.12);
    const flap = still ? 1 : 0.45 + 0.55 * Math.abs(Math.sin(time * 28)); ball(c, -4, -26, 11, '#ffffffe6', 18 * flap); ball(c, 12, -26, 10, '#ffffffe6', 16 * flap);
    c.beginPath(); c.ellipse(0, 0, 31, 23, 0, 0, TAU); c.fillStyle = '#ffc92e'; c.fill(); c.save(); c.clip(); box(c, -18, -24, 8, 48, 0, '#0b2c3d'); box(c, -3, -24, 8, 48, 0, '#0b2c3d'); c.restore(); ball(c, 19, -5, 4, '#0b2c3d'); c.restore();
  }
  function drawMole(m) {
    const u = T * (w < 600 ? 0.0058 : 0.0068); c.save(); c.translate(m.x, ground + T * 0.02); c.scale(u, u); ball(c, 0, 4, 78, '#8a5a33', 20); ball(c, 0, 0, 62, '#2d1a0d', 14);
    c.save(); c.beginPath(); c.rect(-90, -200, 180, 200); c.ellipse(0, 0, 62, 14, 0, 0, Math.PI); c.clip(); c.translate(0, (1 - m.up) * 140);
    c.fillStyle = '#7a5238'; c.beginPath(); c.moveTo(-48, 20); c.lineTo(-48, -80); c.arc(0, -80, 48, Math.PI, 0); c.lineTo(48, 20); c.fill(); ball(c, 0, -58, 29, '#b98a66', 21); ball(c, 0, -72, 11, '#ff8fa3', 8); box(c, -7, -58, 14, 12, 2, '#fff');
    if (m.dizzy > 0) { c.strokeStyle = '#1d120b'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); for (const x of [-19, 19]) { c.moveTo(x - 6, -98); c.lineTo(x + 6, -86); c.moveTo(x + 6, -98); c.lineTo(x - 6, -86); } c.stroke(); } else for (const x of [-19, 19]) ball(c, x, -92, 6, '#1d120b');
    c.restore(); c.restore();
  }
  function drawBalloon(b) { const x = b.x + Math.sin(time * 1.3 + b.s) * T * 0.12, r = b.r * T; c.strokeStyle = S.dark ? '#ffffff80' : '#1b235280'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, b.y + r); c.quadraticCurveTo(x + Math.sin(time * 2 + b.s) * r * 0.5, b.y + r * 2, x, b.y + r * 2.9); c.stroke(); ball(c, x, b.y, r, b.c, r * 1.2); poly(c, b.c, x - r * 0.2, b.y + r * 1.35, x + r * 0.2, b.y + r * 1.35, x, b.y + r * 1.1); ball(c, x - r * 0.35, b.y - r * 0.45, r * 0.2, '#ffffffa0', r * 0.32); }
  function drawPlane() {
    if (plane.wait > 0) return; const y = T * 0.62 + Math.sin(time * 1.4) * T * 0.06, u = T * 0.0085; c.save(); c.translate(plane.x, y); c.scale(u, u);
    c.font = `700 34px ${FONT}`; const words = canvas.dataset.banner, long = c.measureText(words).width + 44; c.strokeStyle = S.dark ? '#fff' : '#30343f'; c.lineWidth = 2; c.beginPath(); c.moveTo(-60, 4); c.lineTo(-100, 4); c.stroke();
    const wave = x => Math.sin(time * 5 + x * 0.018) * 6; c.fillStyle = '#fff'; c.beginPath(); for (let x = 0; x <= long; x += 12) c.lineTo(-100 - x, -22 + wave(x)); c.lineTo(-100 - long - 18, 4 + wave(long)); for (let x = long; x >= 0; x -= 12) c.lineTo(-100 - x, 30 + wave(x)); c.fill();
    c.fillStyle = '#d9232e'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(words, -100 - long / 2, 6 + wave(long / 2) * 0.6);
    poly(c, '#c92f2c', -56, -2, -70, -34, -48, -34, -30, -6); box(c, -62, -14, 116, 32, 16, '#e8433f'); ball(c, 8, -14, 17, '#d5f0fb', 14); box(c, -24, 0, 50, 10, 5, '#ffd23f'); ball(c, 58, 2, 6, '#30343f'); const p = still ? 24 : 26 * Math.abs(Math.sin(time * 31)) + 3; box(c, 60, 2 - p, 5, p * 2, 2.5, S.dark ? '#c9cfdb' : '#30343f'); c.restore();
  }
  function drawSnake() {
    if (snake.wait > 0) return; const p = trail(), l = lengths(p), from = Math.max(0, snake.s - LONG * T), [hx, hy, a] = along(p, l, snake.s); c.strokeStyle = '#ffd23f'; c.lineWidth = T * 0.24; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(...along(p, l, from).slice(0, 2));
    for (let i = 1; i < 5; i++) if (l[i] > from && l[i] < snake.s) c.lineTo(...p[i]); c.lineTo(hx, hy); c.stroke();
    c.save(); c.translate(hx, hy); c.rotate(a); c.scale(T / 100, T / 100); if (Math.sin(time * 6) > 0.4) { c.strokeStyle = '#e8433f'; c.lineWidth = 3; c.beginPath(); c.moveTo(12, 0); c.lineTo(26, 0); c.stroke(); } for (const y of [-6, 6]) ball(c, 2, y, 3, '#15382a'); c.restore();
  }
  const shade = hex => `rgb(${[1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.72)).join()})`;
  function drawLetter(l) {
    const x = x0 + (l.col + 0.5) * T, y = (l.row ? ground : ground - T) + l.y * T, s = T * 0.965; c.save(); c.translate(x, y); c.scale(1 + l.sq, 1 - l.sq); if (Math.abs(l.turn) > 0.01) { c.translate(0, -s / 2); c.rotate(l.turn); c.translate(0, s / 2); }
    box(c, -s / 2, -s, s, s, s * 0.15, shade(l.color)); box(c, -s / 2, -s, s, s * 0.91, s * 0.15, l.color); c.fillStyle = l.color === '#ffd23f' || l.color === '#ff8a3d' || l.color === '#ff6fa5' ? '#2a1607' : '#fff';
    c.font = `700 ${s * 0.68}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(l.ch, 0, -s * 0.215); c.restore();
  }

  function draw() {
    c.fillStyle = S.sky; c.fillRect(0, 0, w, h); const lean = mouse && !still ? (mouse.x / w - 0.5) : 0;
    if (S.dark) for (const [x, y, r, p] of stars) { c.globalAlpha = 0.55 + 0.45 * Math.sin(time * 1.6 + p); ball(c, x, y, r, '#fff'); } c.globalAlpha = 1;
    const sx = w * 0.86 - lean * 8, sy = h * 0.2, sr = clamp(T * 0.42, 20, 58); ball(c, sx, sy, sr * (1.35 + (still ? 0 : Math.sin(time * 1.2) * 0.05)), S.sun + '40'); ball(c, sx, sy, sr, S.sun); if (S.dark) for (const [x, y, r] of [[-0.35, -0.3, 0.2], [0.3, 0.1, 0.28], [-0.2, 0.5, 0.14]]) ball(c, sx + x * sr, sy + y * sr, r * sr, '#e6d9ae');
    for (const m of clouds) { c.save(); c.translate(m.x - lean * 14 * m.s, m.y); c.scale(m.s, m.s); ball(c, 0, 0, 44, S.cloud, 17); ball(c, -18, -13, 21, S.cloud); ball(c, 13, -19, 26, S.cloud); c.restore(); }
    for (const [color, tall, wide, slide] of [[S.far, 1.5, 4.6, 16], [S.near, 0.85, 3.3, 30]]) { c.fillStyle = color; c.beginPath(); c.moveTo(-50, h); for (let i = -1; (i - 1) * wide * T < w + 60; i++) { const x = i * wide * T - lean * slide; if (i < 0) c.lineTo(x, ground); c.quadraticCurveTo(x + wide * T / 2, ground - tall * 2 * T * (0.75 + 0.25 * Math.sin(i * 2.4)), x + wide * T, ground - T * 0.12); } c.lineTo(w + 60, h); c.fill(); }
    dress?.back(c, w, h, T, time); drawPlane(); for (const b of balloons) drawBalloon(b);
    c.fillStyle = S.grass; c.fillRect(0, ground - T * 0.12, w, h);
    for (const p of props) { c.save(); c.translate(p.x, ground + T * 0.01); c.scale(T * 0.125, T * 0.125); if (p.kind === 'fest') { if (w < 600) c.scale(0.72, 0.72); dress.put(c, p.n, time); c.restore(); continue; } if (p.kind !== 'house' && !still) c.transform(1, 0, Math.sin(time * 1.1 + p.sway) * 0.03, 1, 0, 0); Art[p.kind](c, p.more); c.restore(); }
    for (const l of letters) if (l.row) drawLetter(l); for (const l of letters) if (!l.row) drawLetter(l);
    drawSnake(); drawBird(); for (const m of moles) drawMole(m);
    // The road is the colour of the page, so the traffic drives along the top edge of the games below.
    const road = ground + T * 0.12; c.fillStyle = '#15171c'; c.fillRect(0, road, w, h); c.fillStyle = '#ffffff5c'; for (let x = (w / 2) % (T * 0.7) - T * 0.7; x < w; x += T * 0.7) c.fillRect(x, h - T * 0.09, T * 0.36, Math.max(2, T * 0.035));
    for (const t of traffic) { const u = T * 0.0068; c.save(); c.translate(t.x, h - T * 0.17 + t.hop * T + (still ? 0 : Math.sin(time * 16 + t.x * 0.02) * 0.5)); c.scale(u, u); RIDES[t.kind](t); c.restore(); }
    drawBee(); dress?.front(c, w, h, T, time); for (const s of sparks) { c.globalAlpha = Math.min(1, s.left * 3); ball(c, s.x, s.y, s.r, s.c); } c.globalAlpha = 1;
  }

  // What is under a point, front to back. Each entry reacts when tapped.
  function hit(x, y) {
    const near = (a, b, r) => Math.hypot(x - a, y - b) < Math.max(r, 20);
    if (near(bee.x, bee.y, T * 0.35)) return () => { burst(bee.x, bee.y, ['#ffc92e', '#fff'], 10); bee.x += rnd(-2, 2) * T; bee.y = rnd(0.1, 0.4) * h; mouse = null; Arcade.beep(240, 260, { to: 420, type: 'sawtooth', vol: 0.03 }); };
    for (const t of traffic) if (Math.abs(x - t.x) < T * (t.kind === 'scooter' ? 0.4 : 0.7) && y > h - T * 0.85 && y < h) return () => { t.v = -5; t.hop = -0.01; Arcade.beep(t.kind === 'bus' || t.kind === 'truck' ? 220 : 440, 180, { type: 'square', vol: 0.04 }); };
    for (const m of moles) if (m.up > 0.4 && near(m.x, ground - T * 0.35, T * 0.4)) return () => { m.dizzy = 0.6; m.stay = 0.3; burst(m.x, ground - T * 0.6, ['#ffd23f', '#fff']); Arcade.beep(180, 120, { to: 90, type: 'square', vol: 0.05 }); };
    if (bird.wait < 0 && near(x0 + bird.x * T, top + bird.y * T - T * 0.25, T * 0.32)) return () => { bird.v = -9; Arcade.beep(500, 160, { to: 1000, vol: 0.05 }); };
    for (const l of letters) { const lx = x0 + l.col * T, ly = (l.row ? ground - T : top) + l.y * T; if (x > lx && x < lx + T && y > ly && y < ly + T) return () => { hop(l); if (!l.row) l.turn = any([-1, 1]) * TAU; Arcade.beep(NOTES[l.i], 220, { type: 'triangle', vol: 0.08 }); }; }
    for (const b of balloons) if (near(b.x, b.y, b.r * T * 1.3)) return () => { b.gone = true; burst(b.x, b.y, [b.c, '#fff'], 18); Arcade.beep(700, 90, { to: 200, type: 'square', vol: 0.05 }); };
    if (plane.wait <= 0 && Math.abs(x - plane.x) < T * 0.6 && Math.abs(y - T * 0.62) < T * 0.4) return () => { plane.x += T; burst(plane.x - T, T * 0.62, ['#fff', '#c9cfdb']); Arcade.beep(150, 400, { to: 320, type: 'sawtooth', vol: 0.03 }); };
    return null;
  }
  const at = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener('click', e => { if (still) return; hit(...at(e))?.(); });
  canvas.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || still) return; const [x, y] = at(e); mouse = { x, y, at: time }; canvas.style.cursor = hit(x, y) ? 'pointer' : ''; });
  canvas.addEventListener('pointerleave', () => { if (mouse) mouse.at = -9; });

  function frame(now) { raf = 0; let dt = Math.min(1, (now - last) / 1000 || 0); last = now; for (; dt > 0; dt -= 0.02) step(Math.min(dt, 0.02)); draw(); wake(); }
  function wake() { if (!raf && !still && seen && !document.hidden) raf = requestAnimationFrame(frame); }
  // A calm picture for people who prefer no motion, or who press pause before anything has landed.
  function settle() { for (const l of letters) { l.y = l.v = l.sq = l.turn = 0; } bird.wait = -1; bird.y = 0; bird.v = 0; for (const [i, m] of moles.entries()) m.up = i % 2 ? 0 : 1; bee.x = w * 0.3; bee.y = h * 0.2; dress?.step(0.01, w, h); draw(); }

  size(); reset();
  addEventListener('pageshow', () => { last = performance.now(); wake(); });
  new ResizeObserver(() => { size(); if (!still) draw(); }).observe(canvas);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; last = performance.now(); wake(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => { last = performance.now(); wake(); });
  document.fonts?.ready.then(() => { if (still) draw(); });

  return {
    get sky() { return S.sky; },
    theme(f) { F = f; dress = f && Fest.show(f); S = f?.sky || skyAt(new Date().getHours()); size(); if (still) { dress?.step(0.01, w, h); draw(); } },
    set still(on) { const was = still; still = on; if (on) { cancelAnimationFrame(raf); raf = 0; if (!letters.every(l => l.down) || !was) settle(); } else { last = performance.now(); wake(); } },
    cheer() { letters.forEach((l, i) => setTimeout(() => hop(l, 5), i * 25)); },
  };
})();
