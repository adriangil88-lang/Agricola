'use strict';
const A = require('../src/engine.js'), C = require('../src/cards.js'); require('../src/cards_minor_fx.js'); require('../src/cards_occ_fx.js');
let bad = 0; const fail = (m, c) => { bad++; console.log('FAIL', m, JSON.stringify(c || {})); };
const base = C.newGame({ players: [{ name: 'S' }], seed: 5, settings: { notices: false, cards: true } });
const order = []; for (const st of A.STAGES) order.push(...st.map(c => c.id).reverse());
const occPick = base.players[0].hand.occ.slice().reverse().slice(0, 3), minPick = C.newGame({ players: [{ name: 'S' }], seed: 77, settings: { notices: false, cards: true } }).players[0].hand.minor.slice(0, 4);
const s = C.newGame({ players: [{ name: 'S' }], seed: 5, settings: { notices: false, cards: true }, roundOrder: order, handPick: { occ: occPick, minor: minPick } });
if (s.roundCards.slice(1).join() !== order.join()) fail('order', s.roundCards);
if (!occPick.every(id => s.players[0].hand.occ.includes(id))) fail('occ pick');
if (!minPick.every(id => s.players[0].hand.minor.includes(id))) fail('min pick');
if (s.players[0].hand.occ.length !== 7 || s.players[0].hand.minor.length !== 7) fail('hand size');
const dup = new Set(s.players[0].hand.occ); if (dup.size !== 7) fail('dup');
const bad2 = C.newGame({ players: [{ name: 'S' }], seed: 5, settings: { notices: false, cards: true }, roundOrder: order.slice().reverse() });   // orden que mezcla etapas: se ignora
if (bad2.roundCards.slice(1).join() === order.slice().reverse().join()) fail('stage mixing accepted');
A.run(s); let n = 0; while (s.pending && !s.over && n++ < 40000) A.choose(s, Math.floor(Math.random() * s.pending.options.length)); if (!s.over) fail('unfinished');
console.log('solo choice test bad', bad);
