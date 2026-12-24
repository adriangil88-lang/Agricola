'use strict';
/* Solo campaign: goals, food bonus, permanent occupations (all 96 as permanent, random play to the end) */
const A = require('../src/engine.js'), C = require('../src/cards.js');
require('../src/cards_minor_fx.js'); require('../src/cards_occ_fx.js');
const OD = require('../src/cards_occ_data.js').OCC_DATA.filter(c => parseInt(c.players, 10) <= 1).map(c => c.id);
let bad = 0, n = 0; const fail = (m, c) => { bad++; if (bad < 12) console.log('FAIL', m, JSON.stringify(c || {})); };
// goals per the appendix: 50,55,59,62,64,65,66,67 then +1
const G = [50, 55, 59, 62, 64, 65, 66, 67, 68, 69, 70];
G.forEach((g, i) => { if (C.campGoal(i + 1) !== g) fail('goal', { n: i + 1, got: C.campGoal(i + 1), g }); });
for (const [sc, goal, f] of [[50, 50, 0], [51, 50, 0], [52, 50, 1], [59, 50, 4], [49, 50, 0]]) if (C.campFood(sc, goal) !== f) fail('food', { sc, goal, f });
let seed = 4000;
for (const id of OD) {
  for (const k of [1, 3]) {
    const perm = [id]; const extra = OD.filter(x => x !== id); for (let i = 1; i < k; i++) perm.push(extra[(seed + i * 7) % extra.length]);
    const camp = { n: k + 1, perm, food: 3 };
    let s;
    try {
      s = C.newGame({ players: [{ name: 'P' }], seed: ++seed, settings: { notices: false }, campaign: camp });
      const p = s.players[0];
      if (p.hand.occ.length !== 7 - perm.length) fail('hand', { id, len: p.hand.occ.length });
      for (const q of perm) { if (!p.occs.includes(q)) fail('perm-missing', { q }); if (p.hand.occ.includes(q) || s.cardDeck.occ.includes(q)) fail('perm-in-deck', { q }); }
      if (p.occCount !== 0) fail('occCount', { occCount: p.occCount });
      if (s.campaign.goal !== C.campGoal(k + 1)) fail('goal-state', {});
      A.run(s); let st = 0;
      while (s.pending && !s.over && st++ < 20000) { const o = s.pending.options; A.choose(s, Math.floor(Math.random() * o.length)); }
      if (!s.over) fail('not-finished', { id, k }); else n++;
      for (const q of s.players) for (const r of ['food', 'wood', 'clay', 'reed', 'stone', 'grain', 'veg']) if (q[r] < 0) fail('negative', { id, r });
    } catch (e) { fail('exception', { id, k, e: e.stack.split('\n').slice(0, 3).join('|') }); }
  }
}
console.log('campaign games', n, 'bad', bad);
