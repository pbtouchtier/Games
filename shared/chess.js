// Chess rules and a small computer player. Squares are rank * 16 + file, so (sq & 0x88) means off the board.
// Pieces: 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king. White is positive, black negative.
const Chess = (() => {
  const STEPS = { 2: [31, 33, 14, 18, -31, -33, -14, -18], 3: [15, 17, -15, -17], 4: [16, -16, 1, -1] };
  STEPS[5] = STEPS[6] = [...STEPS[3], ...STEPS[4]];
  const KEEP = new Uint8Array(128).fill(15); // castling rights left after a move touches a square: 1 K, 2 Q, 4 k, 8 q
  KEEP[4] = 12; KEEP[7] = 14; KEEP[0] = 13; KEEP[116] = 3; KEEP[119] = 11; KEEP[112] = 7;
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', LETTERS = ' pnbrqk';

  function load(fen = START) {
    const [rows, side, castle, ep, half] = fen.split(' '), g = { b: new Int8Array(128), side: side === 'w' ? 1 : -1, castle: 0, ep: -1, half: +half || 0, king: { 1: 0, [-1]: 0 } };
    rows.split('/').forEach((row, i) => { let f = 0; for (const ch of row) { if (ch > '0' && ch < '9') { f += +ch; continue; } const p = LETTERS.indexOf(ch.toLowerCase()), w = ch !== ch.toLowerCase() ? 1 : -1, sq = (7 - i) * 16 + f++; g.b[sq] = p * w; if (p === 6) g.king[w] = sq; } });
    for (const [i, ch] of [...'KQkq'].entries()) if (castle.includes(ch)) g.castle |= 1 << i;
    if (ep !== '-') g.ep = (+ep[1] - 1) * 16 + ep.charCodeAt(0) - 97;
    return g;
  }
  function attacked(g, sq, by) {
    const b = g.b;
    for (const d of [15, 17]) { const s = sq - d * by; if (!(s & 0x88) && b[s] === by) return true; }
    for (const d of STEPS[2]) { const s = sq + d; if (!(s & 0x88) && b[s] === 2 * by) return true; }
    for (let i = 0; i < 8; i++) {
      const d = STEPS[5][i], slider = i < 4 ? 3 : 4;
      for (let s = sq + d, n = 1; !(s & 0x88); s += d, n++) { const p = b[s] * by; if (!b[s]) continue; if (p === slider || p === 5 || (p === 6 && n === 1)) return true; break; }
    }
    return false;
  }
  const inCheck = (g, side = g.side) => attacked(g, g.king[side], -side);

  function pseudo(g, loud) { // loud: only captures and promotions
    const { b, side } = g, out = [];
    const add = (f, t, c, kind) => { out.push({ f, t, c, kind, p: 0 }); };
    for (let f = 0; f < 128; f++) {
      if (f & 0x88) { f += 7; continue; }
      const p = b[f] * side; if (p <= 0) continue;
      if (p === 1) {
        const last = side === 1 ? 7 : 0, first = side === 1 ? 1 : 6;
        const pawn = (t, c, kind) => { if (t >> 4 === last) for (const q of [5, 2, 4, 3]) out.push({ f, t, c, kind, p: q }); else if (!loud || c) add(f, t, c, kind); };
        const one = f + 16 * side;
        if (!b[one]) { pawn(one, 0); if (!loud && f >> 4 === first && !b[one + 16 * side]) add(f, one + 16 * side, 0, 'double'); }
        for (const t of [one - 1, one + 1]) if (!(t & 0x88)) { if (b[t] * side < 0) pawn(t, b[t]); else if (t === g.ep) add(f, t, -side, 'ep'); }
        continue;
      }
      for (const d of STEPS[p]) for (let t = f + d; !(t & 0x88); t += d) { const c = b[t]; if (c * side > 0) break; if (c || !loud) add(f, t, c); if (c || p === 2 || p === 6) break; }
      if (p === 6 && !loud) {
        const r = side === 1 ? 0 : 112, k = side === 1 ? 1 : 4;
        if (g.castle & k && !b[r + 5] && !b[r + 6] && !attacked(g, r + 4, -side) && !attacked(g, r + 5, -side)) add(f, r + 6, 0, 'castle');
        if (g.castle & (k * 2) && !b[r + 3] && !b[r + 2] && !b[r + 1] && !attacked(g, r + 4, -side) && !attacked(g, r + 3, -side)) add(f, r + 2, 0, 'castle');
      }
    }
    return out;
  }
  function make(g, m) {
    const { b, side } = g, p = b[m.f], was = { castle: g.castle, ep: g.ep, half: g.half, p };
    b[m.f] = 0; b[m.t] = m.p ? m.p * side : p;
    if (m.kind === 'ep') b[m.t - 16 * side] = 0;
    if (m.kind === 'castle') { const short = m.t > m.f; b[short ? m.t - 1 : m.t + 1] = 4 * side; b[short ? m.t + 1 : m.t - 2] = 0; }
    if (p === 6 * side) g.king[side] = m.t;
    g.ep = m.kind === 'double' ? m.f + 16 * side : -1; g.castle &= KEEP[m.f] & KEEP[m.t]; g.half = m.c || p === side ? 0 : g.half + 1; g.side = -side;
    return was;
  }
  function unmake(g, m, was) {
    const side = -g.side, b = g.b; g.side = side; b[m.f] = was.p; b[m.t] = m.kind === 'ep' ? 0 : m.c;
    if (m.kind === 'ep') b[m.t - 16 * side] = m.c;
    if (m.kind === 'castle') { const short = m.t > m.f; b[short ? m.t - 1 : m.t + 1] = 0; b[short ? m.t + 1 : m.t - 2] = 4 * side; }
    if (was.p === 6 * side) g.king[side] = m.f;
    g.castle = was.castle; g.ep = was.ep; g.half = was.half;
  }
  function moves(g) { return pseudo(g).filter(m => { const u = make(g, m), ok = !inCheck(g, -g.side); unmake(g, m, u); return ok; }); }
  function key(g) { // en passant only counts when a pawn could actually take
    const canTake = g.ep >= 0 && [15, 17].some(d => { const s = g.ep - d * g.side; return !(s & 0x88) && g.b[s] === g.side; });
    return g.b.join('') + g.side + ',' + g.castle + ',' + (canTake ? g.ep : -1);
  }
  function tooFewPieces(g) { const left = []; g.b.forEach(p => { if (p && Math.abs(p) !== 6) left.push(Math.abs(p)); }); return !left.length || (left.length === 1 && (left[0] === 2 || left[0] === 3)); }

  const WORTH = [0, 100, 320, 330, 500, 900, 0];
  const T = { // bonus by square, from White's side with the eighth rank first
    1: '0 0 0 0 0 0 0 0 50 50 50 50 50 50 50 50 10 10 20 30 30 20 10 10 5 5 10 25 25 10 5 5 0 0 0 20 20 0 0 0 5 -5 -10 0 0 -10 -5 5 5 10 10 -20 -20 10 10 5 0 0 0 0 0 0 0 0',
    2: '-50 -40 -30 -30 -30 -30 -40 -50 -40 -20 0 0 0 0 -20 -40 -30 0 10 15 15 10 0 -30 -30 5 15 20 20 15 5 -30 -30 0 15 20 20 15 0 -30 -30 5 10 15 15 10 5 -30 -40 -20 0 5 5 0 -20 -40 -50 -40 -30 -30 -30 -30 -40 -50',
    3: '-20 -10 -10 -10 -10 -10 -10 -20 -10 0 0 0 0 0 0 -10 -10 0 5 10 10 5 0 -10 -10 5 5 10 10 5 5 -10 -10 0 10 10 10 10 0 -10 -10 10 10 10 10 10 10 -10 -10 5 0 0 0 0 5 -10 -20 -10 -10 -10 -10 -10 -10 -20',
    4: '0 0 0 0 0 0 0 0 5 10 10 10 10 10 10 5 -5 0 0 0 0 0 0 -5 -5 0 0 0 0 0 0 -5 -5 0 0 0 0 0 0 -5 -5 0 0 0 0 0 0 -5 -5 0 0 0 0 0 0 -5 0 0 0 5 5 0 0 0',
    5: '-20 -10 -10 -5 -5 -10 -10 -20 -10 0 0 0 0 0 0 -10 -10 0 5 5 5 5 0 -10 -5 0 5 5 5 5 0 -5 0 0 5 5 5 5 0 -5 -10 5 5 5 5 5 0 -10 -10 0 5 0 0 0 0 -10 -20 -10 -10 -5 -5 -10 -10 -20',
    6: '-30 -40 -40 -50 -50 -40 -40 -30 -30 -40 -40 -50 -50 -40 -40 -30 -30 -40 -40 -50 -50 -40 -40 -30 -30 -40 -40 -50 -50 -40 -40 -30 -20 -30 -30 -40 -40 -30 -30 -20 -10 -20 -20 -20 -20 -20 -20 -10 20 20 0 0 0 0 20 20 20 30 10 0 0 10 30 20',
  };
  for (const k in T) T[k] = T[k].split(' ').map(Number);
  function rate(g) { // from the side to move
    let s = 0, heavy = 0, wk = 0, bk = 0;
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const p = g.b[sq]; if (!p) continue;
      const a = p > 0 ? p : -p, r = sq >> 4, f = sq & 7;
      if (a === 6) { if (p > 0) wk = sq; else bk = sq; continue; }
      if (a > 1) heavy += WORTH[a];
      const v = WORTH[a] + T[a][(p > 0 ? 7 - r : r) * 8 + f]; s += p > 0 ? v : -v;
    }
    const middle = sq => -8 * (Math.abs((sq >> 4) - 3.5) + Math.abs((sq & 7) - 3.5));
    if (heavy < 2700) { // endgame: kings come to the middle, and the stronger side chases the weaker king
      s += middle(wk) - middle(bk); const apart = Math.max(Math.abs((wk >> 4) - (bk >> 4)), Math.abs((wk & 7) - (bk & 7)));
      if (s > 250) s += -middle(bk) * 1.5 - apart * 8; else if (s < -250) s -= -middle(wk) * 1.5 - apart * 8;
    } else s += T[6][(7 - (wk >> 4)) * 8 + (wk & 7)] - T[6][(bk >> 4) * 8 + (bk & 7)];
    return s * g.side;
  }
  const loudness = m => (m.c ? 10 * WORTH[Math.abs(m.c)] + 1000 : 0) + (m.p ? WORTH[m.p] : 0);
  let nodes, deadline;
  function sorted(g, list) { for (const m of list) m.o = loudness(m) - (m.c ? WORTH[Math.abs(g.b[m.f])] / 10 : 0); return list.sort((a, b) => b.o - a.o); }
  function tick() { if ((++nodes & 1023) === 0 && performance.now() > deadline) throw 'time'; }
  function quiet(g, alpha, beta) {
    tick(); const stand = rate(g); if (stand >= beta) return beta; if (stand > alpha) alpha = stand;
    for (const m of sorted(g, pseudo(g, true))) {
      const u = make(g, m); if (inCheck(g, -g.side)) { unmake(g, m, u); continue; }
      let v; try { v = -quiet(g, -beta, -alpha); } finally { unmake(g, m, u); }
      if (v >= beta) return beta; if (v > alpha) alpha = v;
    }
    return alpha;
  }
  function search(g, depth, alpha, beta, ply) {
    if (g.half >= 100) return 0;
    const check = inCheck(g); if (check) depth++;
    if (depth <= 0) return quiet(g, alpha, beta);
    tick(); let any = false;
    for (const m of sorted(g, pseudo(g))) {
      const u = make(g, m); if (inCheck(g, -g.side)) { unmake(g, m, u); continue; }
      any = true; let v; try { v = -search(g, depth - 1, -beta, -alpha, ply + 1); } finally { unmake(g, m, u); }
      if (v >= beta) return beta; if (v > alpha) alpha = v;
    }
    return any ? alpha : check ? -30000 + ply : 0;
  }
  // Looks deeper and deeper until time or depth runs out. noise makes weaker levels less exact.
  function think(g, { depth, ms, noise = 0 }, seen = new Map()) {
    nodes = 0; deadline = Infinity;
    const list = sorted(g, moves(g)).map(m => ({ m, v: 0, fuzz: (Math.random() - 0.5) * 2 * noise })); let best = list[0];
    const began = performance.now();
    try {
      for (let d = 1; d <= depth; d++) {
        let alpha = -Infinity, top = null;
        for (const x of list) {
          const u = make(g, x.m), times = seen.get(key(g)) || 0;
          try { x.v = times >= 2 ? 0 : -search(g, d - 1, -Infinity, noise ? Infinity : -alpha, 1); } finally { unmake(g, x.m, u); }
          x.v += x.fuzz - (times === 1 ? 25 : 0);
          if (x.v > alpha) { alpha = x.v; top = x; }
        }
        best = top; list.splice(list.indexOf(top), 1); list.unshift(top);
        deadline = began + ms; // the first, shallow pass always finishes
        if (performance.now() > deadline || Math.abs(best.v) > 29000) break;
      }
    } catch (e) { if (e !== 'time') throw e; }
    return best?.m;
  }
  return { load, moves, make, unmake, inCheck, key, tooFewPieces, think };
})();
if (typeof module !== 'undefined') module.exports = Chess;
