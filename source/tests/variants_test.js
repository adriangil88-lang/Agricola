'use strict';
const A = require('../src/engine.js'), C = require('../src/cards.js');
require('../src/cards_minor_fx.js'); require('../src/cards_occ_fx.js');
let bad = 0; const fail = (m, c) => { bad++; if (bad < 12) console.log('FAIL', m, JSON.stringify(c || {})); };
let n = 0, seed = 100;
for (const v of [{ draft: 'full' }, { draft: 'quick' }, { draft: 'ten' }, { living: '5' }, { living: '3' }, { draft: 'full', living: '5' }])
  for (const np of [1, 2, 3, 4, 5]) for (let k = 0; k < 3; k++) {
    const s = C.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed: ++seed, settings: { notices: false, variants: v } });
    A.run(s); const all0 = new Set(); let st = 0, seenDraft = 0, handAtStart = null;
    while (s.pending && !s.over && st++ < 60000) {
      if (s.pending.kind === 'draft') seenDraft++;
      if (!handAtStart && s.round >= 1) handAtStart = s.players.map(p => [p.hand.occ.length, p.hand.minor.length]);
      A.choose(s, Math.floor(Math.random() * s.pending.options.length));
    }
    if (!s.over) { fail('unfinished', { v, np }); continue; }
    n++;
    const total = s.players.map(p => p.hand.occ.length + p.hand.minor.length + p.occs.length + p.minors.length);
    const dupes = []; const seen = {};
    s.players.forEach(p => [].concat(p.hand.occ, p.hand.minor, p.occs, p.minors).forEach(id => { if (seen[id]) dupes.push(id); seen[id] = 1; }));
    if (dupes.length) fail('dupe-card', { v, np, dupes });
    if (v.draft && !seenDraft && np > 1 && v.draft !== 'ten') fail('no draft', { v, np });
    const sz = (v.living === '5') ? [5, 5] : (v.living === '3') ? [3, 3] : (v.draft === 'ten') ? [7, 7] : [7, 7];
    if (handAtStart && np > 1 && !v.living) handAtStart.forEach((h, i) => { const perm = 0; if (h[0] !== 7 || h[1] !== 7) fail('hand size', { v, np, h }); });
    if (handAtStart && v.living === '3' && np > 1) handAtStart.forEach(h => { if (h[0] !== 3 || h[1] !== 3) fail('living3 start', { v, np, h }); });
  }
console.log('variant games', n, 'bad', bad);
