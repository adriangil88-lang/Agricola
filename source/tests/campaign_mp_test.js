'use strict';
const A = require('../src/engine.js'), C = require('../src/cards.js');
require('../src/cards_minor_fx.js'); require('../src/cards_occ_fx.js');
const OD = require('../src/cards_occ_data.js').OCC_DATA.filter(c => parseInt(c.players, 10) <= 3).map(c => c.id);
let bad = 0; const fail = (m, c) => { bad++; if (bad < 10) console.log('FAIL', m, JSON.stringify(c || {})); };
const exp = { 4: [[7, 5, 4, 3], [8, 5, 3, 2], [9, 6, 3, 1]], 3: [[7, 5, 3], [8, 5, 2], [9, 5, 1]], 2: [[1, 0], [2, 0], [3, 0]] };
for (const np of [2, 3, 4]) for (let g = 1; g <= 3; g++) {
  const rows = Array.from({ length: np }, (_, i) => ({ total: 50 - i * 5, tiebreak: 0 })).reverse();   // player np-1 wins
  const r = C.mpPoints(np, g, rows); const want = exp[np][g - 1];
  rows.forEach((_, pid) => { const rank = np - 1 - pid; if (r.pts[pid] !== want[rank]) fail('pts', { np, g, pid, got: r.pts[pid], want: want[rank] }); });
  if (r.winner !== np - 1 || r.lasts.join() !== '0') fail('winner/last', { np, g, r });
}
let n = 0, seed = 7000;
for (const np of [2, 3, 4]) for (let k = 0; k < 20; k++) {
  const keep = Array.from({ length: np }, (_, i) => (k % 3 === 0 && i === 0) ? null : OD[(seed + i * 11 + k) % OD.length]).filter((x, i, a) => !x || a.indexOf(x) === i);
  while (keep.length < np) keep.push(null);
  const s = C.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed: ++seed, settings: { notices: false }, startPlayer: k % np, bonusFood: { [(k + 1) % np]: 1 }, campaign: { mp: true, n: 2, keep } });
  if (s.start !== k % np) fail('start', { np, k, start: s.start });
  s.players.forEach((p, i) => { const want = (i === s.start ? 2 : 3) + (i === (k + 1) % np ? 1 : 0); if (p.food !== want) fail('food', { np, i, got: p.food, want }); if (p.hand.occ.length !== 7) fail('hand', {}); if (keep[i] && !p.occs.includes(keep[i])) fail('keep-missing', {}); if (keep[i] && (p.hand.occ.includes(keep[i]) || s.cardDeck.occ.includes(keep[i]))) fail('keep-in-deck', {}); });
  A.run(s); let st = 0; while (s.pending && !s.over && st++ < 40000) A.choose(s, Math.floor(Math.random() * s.pending.options.length));
  if (!s.over) fail('unfinished', { np, k }); else n++;
}
console.log('mp campaign games', n, 'bad', bad);
