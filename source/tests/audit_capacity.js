'use strict';
/* Independent animal-capacity check (no cards): engine canHold vs brute force, on farms from self-play */
const E = require('../src/engine.js'), AI = require('../src/ai.js'); const W = require('../ai/weights_state.json');
const secs = +process.argv[2] || 60, t0 = Date.now(); let n = 0, bad = 0, capbad = 0;
function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function brute(p, need) {
  const ps = E.pastures(p), caps = ps.map(q => 2 * q.cells.length * Math.pow(2, q.cells.filter(c => p.stable[c]).length));
  let singles = 1; const inP = new Set(); ps.forEach(q => q.cells.forEach(c => inP.add(c))); for (let i = 0; i < 15; i++) if (p.stable[i] && !inP.has(i)) singles++;
  const nd = [need.sheep, need.boar, need.cattle];
  function rec(k, r) { if (k === caps.length) return r[0] + r[1] + r[2] <= singles; for (let t = -1; t < 3; t++) { const nr = r.slice(); if (t >= 0) nr[t] = Math.max(0, nr[t] - caps[k]); if (rec(k + 1, nr)) return true; } return false; }
  return { ok: rec(0, nd), caps };
}
let seed = 500;
while (Date.now() - t0 < secs * 1000) {
  const r = rng(seed++); const np = 1 + Math.floor(r() * 4);
  const s = E.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed });
  E.run(s); let st = 0;
  while (s.pending && !s.over && st++ < 6000) {
    const pd = s.pending; E.choose(s, AI.decide(s, W.w, 'hard', r).i);
    if (st % 7 === 0) s.players.forEach(p => {
      const ps = E.pastures(p); ps.forEach(q => { const c = 2 * q.cells.length * Math.pow(2, q.cells.filter(x => p.stable[x]).length); if (q.cap !== c) { capbad++; if (capbad < 4) console.log('CAP', q.cap, c); } });
      for (let k = 0; k < 4; k++) { const need = { sheep: Math.floor(r() * 7), boar: Math.floor(r() * 5), cattle: Math.floor(r() * 4) }; const b = brute(p, need); const e = E.canHold(s, p, need); n++; if (b.ok !== e) { bad++; if (bad < 5) console.log('MISMATCH', JSON.stringify(need), 'engine', e, 'brute', b.ok, JSON.stringify(b.caps), 'stables', p.stable.map((x, i) => x ? i : -1).filter(x => x >= 0)); } }
    });
  }
}
console.log({ checks: n, mismatches: bad, capMismatches: capbad });
