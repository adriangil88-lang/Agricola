'use strict';
/* ORÁCULO 4 — sondas dirigidas del REGLAMENTO base (007/008/010), frase a frase, para reglas que los oráculos 1-2 (partidas completas, sin cartas) no ejercitan
   directamente: coste de ocupaciones por espacio y nº de jugadores, Pozo, cocinar animales al tomarlos, renovación, familia, etc.
   Las expectativas se escriben a mano desde el texto del reglamento. Uso: node tests/oracle4.js */
const A = require('../src/engine.js'), C = require('../src/cards.js'); require('../src/cards_minor_fx.js'); require('../src/cards_occ_fx.js');
const J = JSON.stringify; let checks = 0; const V = [];
const ok = (id, c, msg) => { checks++; if (!c) V.push(id + ': ' + (typeof msg === 'function' ? msg() : msg)); };
const RES = ['wood', 'clay', 'reed', 'stone', 'grain', 'veg', 'food'];
function mk(np, seed, round, cards) {
  const s = C.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed, settings: { notices: false, cards: !!cards } });
  A.run(s); if (round) s.round = round; return s;
}
const optIdx = (s, id) => s.pending.options.findIndex(o => o.id === id);
function reveal(s, id) { if (s.spaces[id]) s.spaces[id].revealed = true; }
/* --- Lessons: coste en comida de la 1ª, 2ª y 3ª ocupación según el espacio (007 p.11, 008 p.6/7, 010 p.4) --- */
const LESS = { lessons1: p => p === 0 ? 0 : 1, lessons3: () => 2, lessons4: p => p < 2 ? 1 : 2, lessons5a: () => 2, lessons5b: p => p < 2 ? 1 : 2 };
for (const [sp, np] of [['lessons1', 2], ['lessons3', 3], ['lessons4', 4], ['lessons5a', 5], ['lessons5b', 5]]) for (const k of [0, 1, 2, 3]) {
  const s = mk(np, 700 + k, 3, true), p = s.players[s.pending.pid]; p.food = 9; p.occCount = k; p.occs = Array.from({ length: k }, (_, i) => 'X' + i); p.hand.occ = ['A087']; s.pending = null; A.run(s);
  const i = optIdx(s, 'place:' + sp); if (i < 0) { ok('LESSON-avail', false, sp + ' no ofrecido'); continue; } A.choose(s, i); A.run(s);
  const j = s.pending && s.pending.options.findIndex(o => /A087/.test(o.id)); if (j < 0 || j === undefined) { ok('LESSON-offer', false, sp + ' sin oferta de ocupación'); continue; } const f0 = p.food; A.choose(s, j); A.run(s);
  ok('LESSON-cost', f0 - p.food === LESS[sp](k), () => sp + ' (' + np + 'j) ocupación nº' + (k + 1) + ': esperado ' + LESS[sp](k) + ' real ' + (f0 - p.food));
}
/* --- Pozo (007 p.10 / 008 p.2): 1 comida en cada una de las 5 siguientes casillas de ronda sin carta; menos si quedan menos rondas --- */
for (const R of [1, 5, 9, 10, 12, 13]) {
  const s = mk(2, 710 + R, R), p = s.players[0]; p.wood = 1; p.stone = 3; s.pending = null; A.push(s, { t: 'improve', pid: 0 }); A.run(s);
  const i = optIdx(s, 'major:well1'); if (i < 0) { ok('WELL-offer', false, 'Pozo no ofrecido R' + R + ' ' + s.pending.options.map(o => o.id)); continue; } A.choose(s, i); A.run(s);
  const got = {}; for (const r in s.roundGoods) for (const g of s.roundGoods[r]) if (g.pid === 0 && g.res === 'food') got[r] = (got[r] || 0) + g.n;
  const exp = {}; for (let r = R + 1, n = 0; r <= 14 && n < 5; r++, n++) exp[r] = 1;
  ok('WELL-rounds', J(got) === J(exp), () => 'Pozo R' + R + ' esperado ' + J(exp) + ' real ' + J(got));
}
/* --- Reposición (007 p.6, 008 p.6-7, 010 p.4): cantidad que se añade a cada casilla de acumulación al inicio de cada ronda, por nº de jugadores --- */
const ACC = { forest: [3], clayPit: [1], reedBank: [1], fishing: [{ food: 1 }], sheepMarket: [{ sheep: 1 }], westQuarry: [{ stone: 1 }], pigMarket: [{ boar: 1 }], cattleMarket: [{ cattle: 1 }], eastQuarry: [{ stone: 1 }] };
const ACCN = { forest: { wood: 3 }, clayPit: { clay: 1 }, reedBank: { reed: 1 }, fishing: { food: 1 }, sheepMarket: { sheep: 1 }, westQuarry: { stone: 1 }, pigMarket: { boar: 1 }, cattleMarket: { cattle: 1 }, eastQuarry: { stone: 1 },
  grove: { wood: 2 }, hollow: { clay: 1 }, copse: { wood: 1 }, travelingPlayers: { food: 1 }, copse5: { wood: 1 }, travelPl5: { food: 1 }, riverbank: { wood: 1 }, grove5: { wood: 2 }, hollow5: { clay: 3 } };
for (let np = 1; np <= 6; np++) {
  const s = mk(np, 720 + np, 0); const exp = Object.assign({}, ACCN); if (np === 1) exp.forest = { wood: 2 }; if (np === 3) exp.hollow = { clay: 1 }; if (np === 4) exp.hollow = { clay: 2 };
  for (const id in s.spaces) { const sp = s.spaces[id]; if (sp.t !== 'a' || !exp[id]) continue; if (!sp.revealed && sp.revealed !== undefined && !['forest', 'clayPit', 'reedBank', 'fishing'].includes(id)) continue;
    const rk = Object.keys(exp[id])[0]; ok('ACC-amount', sp.acc && sp.acc[rk] === exp[id][rk], () => id + ' (' + np + 'j) acc ' + J(sp.acc) + ' esperado ' + J(exp[id])); }
}
/* --- Comida inicial (007 p.3, 010 p.1): el jugador inicial 2, los demás 3; en solitario 0 --- */
for (let np = 1; np <= 6; np++) { const s = mk(np, 740 + np, 0); const f = s.players.map(p => p.food).sort(); const exp = np === 1 ? [0] : [2].concat(Array(np - 1).fill(3)); ok('START-food', J(f) === J(exp), () => np + 'j comida inicial ' + J(f) + ' esperado ' + J(exp)); ok('START-people', s.players.every(p => p.people === 2 && rooms(p) === 2), 'personas/habitaciones iniciales'); }
function rooms(p) { return p.cells.filter(c => c === 1).length; }
/* --- Fin de ronda: harvest en 4,7,9,11,13,14 (007 p.9); alimentación solitario 3/adulto, recién nacido 1; mendigo 3 pts --- */
for (const np of [1, 2]) { const s = mk(np, 750 + np, 4), p = s.players[0]; for (const q of s.players) { q.food = 0; q.grain = 0; q.veg = 0; } p.people = 2; p.newborn = 0; s.pending = null; s.phase = 'harvest'; const b0 = p.begging; A.run(s); let g = 0; while (s.pending && s.pending.kind !== 'place' && g++ < 200) { const o = s.pending.options; A.choose(s, Math.max(0, o.findIndex(x => /^(none|no|done|pay|beg)/.test(x.id)))); A.run(s); }
  const need = np === 1 ? 6 : 4; ok('FEED-beg', p.begging - b0 === need, () => np + 'j sin comida: mendigos ' + (p.begging - b0) + ' esperado ' + need); }
/* --- Hornear (007 p.10, 008 p.2, 010 p.3): Hogar 2, Fogón 3 comida/grano; Horno de arcilla 1 grano->5; Horno de piedra hasta 2 granos->4 c/u; ambos Hornos de piedra hasta 4 granos->5 c/u; arcilla+fogón: 1º 5 y resto 3 --- */
const bakeOf = (majors, grain) => { const s = mk(2, 760, 3), p = s.players[0]; p.majors = majors.slice(); p.grain = grain; p.food = 0; s.pending = null; A.push(s, { t: 'bake', pid: 0, optional: true }); A.run(s);
  if (!s.pending || s.pending.kind !== 'bake') return 0; let best = -1, bi = -1; s.pending.options.forEach((o, i) => { if (o.k > best) { best = o.k; bi = i; } }); A.choose(s, bi); A.run(s); return p.food; };
for (const [m, g, e] of [[['fire1'], 3, 6], [['hearth1'], 3, 9], [['clayoven'], 2, 5], [['stoneoven'], 3, 8], [['clayoven', 'hearth1'], 3, 11], [['stoneoven', 'stoneoven2'], 5, 20], [['clayoven', 'clayoven2'], 3, 10]]) {
  const r = bakeOf(m, g); ok('BAKE-table', r === e, () => 'hornear ' + J(m) + ' con ' + g + ' granos: esperado ' + e + ' real ' + r); }
console.log('checks', checks, 'violaciones', V.length); V.slice(0, 40).forEach(v => console.log('  ' + v.slice(0, 300)));
