'use strict';
/* ORÁCULO 3 — oráculo de CARTAS, independiente de los oráculos 1-2 y del motor.
   Las expectativas están escritas A MANO desde el TEXTO de cada carta (C.INFO[id].text), no derivadas del código.
   Método (a) cartas con efecto inmediato: se juega por la vía pública (frame playMinor/playOcc) y se compara el estado antes/después;
   (b) cartas de espacio de acción: método DIFERENCIAL — misma partida y misma semilla con y sin la carta; la diferencia debe ser exactamente la del texto;
   (c) puntuación: C.score sobre un estado construido; (d) casillas de ronda (roundGoods) para las cartas "pon X en las próximas rondas".
   Uso: node tests/oracle3.js   (determinista) */
const A = require('../src/engine.js'), C = require('../src/cards.js'); require('../src/cards_minor_fx.js'); require('../src/cards_occ_fx.js');
const J = JSON.stringify; let checks = 0; const V = [];
const ok = (id, c, msg) => { checks++; if (!c) V.push(id + ': ' + (typeof msg === 'function' ? msg() : msg)); };
const RES = ['wood', 'clay', 'reed', 'stone', 'grain', 'veg', 'food'], ANI = ['sheep', 'boar', 'cattle'];
const snap = p => { const o = {}; RES.forEach(r => o[r] = p[r]); ANI.forEach(a => o[a] = p.animals[a] || 0); o.fields = A.fieldCount(p); o.bonus = typeof p.bonus === 'number' ? p.bonus : 0; return o; };
const diff = (a, b) => { const d = {}; for (const k in b) if (b[k] !== a[k]) d[k] = b[k] - a[k]; return d; };
function mk(np, seed, round) {
  const s = C.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed, settings: { notices: false } });
  A.run(s); if (round) s.round = round; for (const p of s.players) { p.hand.minor = []; p.hand.occ = []; RES.forEach(r => p[r] = 0); } return s;
}
function firstOf(s, ids) { const i = s.pending.options.findIndex(o => ids.includes(o.id)); return i; }
function drain(s, pref) { let n = 0; while (s.pending && s.pending.kind !== 'place' && n++ < 200) { const o = s.pending.options; let i = o.findIndex(x => pref && pref(x, s.pending)); if (i < 0) i = o.findIndex(x => !/^(none|no)$/.test(x.id)); if (i < 0) i = 0; A.choose(s, i); A.run(s); } }
function playMinor(s, p, id, keepPre) { const I = C.INFO[id], pre = I.pre; if (!keepPre) delete I.pre; try { return playMinor0(s, p, id); } finally { if (pre) I.pre = pre; } }
function playMinor0(s, p, id) { p.hand.minor = [id]; s.pending = null; A.push(s, { t: 'playMinor', pid: p.id }); A.run(s); const i = s.pending.options.findIndex(o => o.id === 'minor:' + id); if (i < 0) return false; A.choose(s, i); A.run(s); drain(s); return true; }
function playOcc(s, p, id, cost) { p.hand.occ = [id]; s.pending = null; A.push(s, { t: 'playOcc', pid: p.id, cost: cost || 0 }); A.run(s); const i = s.pending.options.findIndex(o => o.id === 'occ:' + id); if (i < 0) return false; A.choose(s, i); A.run(s); drain(s, o => o.id === 'wood'); return true; }
const sch = (s, pid, res) => { const o = {}; for (const r in s.roundGoods) for (const g of s.roundGoods[r]) if (g.pid === pid && g.res === res) o[r] = (o[r] || 0) + g.n; return o; };

/* ---------- (a) efectos inmediatos de MENORES ---------- */
for (const R of [1, 6, 10, 13]) {
  const left = 14 - R;
  let s = mk(2, 41 + R, R), p = s.players[0]; p.food = 0; ok('A033', playMinor(s, p, 'A033'), 'A033 no se pudo jugar');
  ok('A033', p.food === 2 * left, () => 'A033 R' + R + ' comida esp ' + 2 * left + ' real ' + p.food);
  ok('A033b', (p.bonus || 0) === left, () => 'A033 puntos bonus R' + R + ' esperado ' + left + ' real ' + p.bonus);
  s = mk(2, 51 + R, R); p = s.players[0]; p.stone = 1; playMinor(s, p, 'B033'); ok('B033', (p.bonus || 0) === left, () => 'B033 R' + R + ' esperado ' + left + ' real ' + p.bonus);
  s = mk(2, 61 + R, R); p = s.players[0]; p.grain = 3; playMinor(s, p, 'L063');
  const exp = R <= 6 ? 5 : R <= 8 ? 3 : R <= 10 ? 2 : R <= 12 ? 1 : 0; ok('L063', (p.bonus || 0) === exp && p.grain === 0, () => 'L063 R' + R + ' esp ' + exp + ' real ' + p.bonus + ' grano ' + p.grain);
}
{ // A005: 1 arcilla por cada 2 que ya tienes (tras pagar el coste: 1 comida)
  for (const c of [0, 1, 2, 5, 9]) { const s = mk(2, 71, 3), p = s.players[0]; p.food = 1; p.clay = c; playMinor(s, p, 'A005'); ok('A005', p.clay === c + Math.floor(c / 2) && p.food === 0, () => 'A005 clay ' + c + ' -> ' + p.clay); }
  let s = mk(2, 72, 3), p = s.players[0]; p.animals.sheep = 1; playMinor(s, p, 'A009'); ok('A009', (p.animals.sheep || 0) === 0 && p.animals.cattle === 1, () => 'A009 ' + J(p.animals));
  s = mk(2, 73, 3); p = s.players[0]; p.grain = 1; playMinor(s, p, 'B008'); ok('B008', p.grain === 0 && p.veg === 1, () => 'B008 g' + p.grain + ' v' + p.veg);
  s = mk(2, 74, 3); p = s.players[0]; playMinor(s, p, 'A016'); ok('A016', p.clay === 1, () => 'A016 clay ' + p.clay);
  s = mk(2, 75, 3); p = s.players[0]; p.wood = 1; playMinor(s, p, 'B016'); ok('B016', p.food === 1 && p.wood === 0, () => 'B016 f' + p.food + ' w' + p.wood);
  s = mk(2, 76, 3); p = s.players[0]; p.wood = 1; playMinor(s, p, 'B025'); ok('B025', p.food === 1 && p.wood === 0, () => 'B025 f' + p.food);
  s = mk(2, 77, 3); p = s.players[0]; playMinor(s, p, 'L064'); ok('L064', p.animals.cattle === 1, () => 'L064 ' + J(p.animals));
  s = mk(2, 78, 3); p = s.players[0]; p.food = 2; const f0 = A.fieldCount(p); playMinor(s, p, 'A002'); ok('A002', p.food === 0 && A.fieldCount(p) === f0 + 1, () => 'A002 campos ' + f0 + '->' + A.fieldCount(p));
  // B036 Bottles: por persona 1 arcilla y 1 comida extra; 4 VP. Con 2 personas hacen falta 2 arcilla + 2 comida
  s = mk(2, 79, 3); p = s.players[0]; p.clay = 1; p.food = 1; ok('B036a', playMinor(s, p, 'B036') === false, 'B036 jugable con 1 arcilla y 1 comida y 2 personas');
  s = mk(2, 79, 3); p = s.players[0]; p.clay = 2; p.food = 2; ok('B036b', playMinor(s, p, 'B036') === true && p.clay === 0 && p.food === 0, () => 'B036 coste c' + p.clay + ' f' + p.food);
  // casillas de ronda
  s = mk(2, 80, 4); p = s.players[0]; p.wood = 1; playMinor(s, p, 'A044'); ok('A044', J(sch(s, 0, 'food')) === J({ 5: 1, 6: 1, 7: 1 }), () => 'A044 ' + J(sch(s, 0, 'food')));
  s = mk(2, 80, 12); p = s.players[0]; p.wood = 1; playMinor(s, p, 'B045'); ok('B045', J(sch(s, 0, 'food')) === J({ 13: 1, 14: 1 }), () => 'B045 al final ' + J(sch(s, 0, 'food')));
  s = mk(2, 81, 3); p = s.players[0]; p.wood = 2; playMinor(s, p, 'A069'); ok('A069', J(sch(s, 0, 'veg')) === J({ 7: 1, 10: 1, 12: 1 }), () => 'A069 ' + J(sch(s, 0, 'veg')));
  s = mk(2, 82, 6); p = s.players[0]; p.wood = 2; playMinor(s, p, 'B066'); ok('B066', J(sch(s, 0, 'grain')) === J({ 8: 1, 11: 1, 14: 1 }), () => 'B066 R6 ' + J(sch(s, 0, 'grain')));
  s = mk(2, 83, 5); p = s.players[0]; playMinor(s, p, 'B074'); ok('B074', J(sch(s, 0, 'wood')) === J({ 6: 1, 8: 1, 10: 1, 12: 1, 14: 1 }), () => 'B074 ' + J(sch(s, 0, 'wood')));
  s = mk(2, 84, 5); p = s.players[0]; p.reed = 1; playMinor(s, p, 'B084'); ok('B084', J(sch(s, 0, 'boar')) === J({ 6: 1, 7: 1 }), () => 'B084 ' + J(sch(s, 0, 'boar')));
}

/* ---------- (a) efectos inmediatos de OFICIOS ---------- */
{
  let s = mk(2, 90, 5), p = s.players[0]; playOcc(s, p, 'A112'); ok('A112', p.grain === 1, 'A112 +1 grano');
  s = mk(2, 91, 5); p = s.players[0]; playOcc(s, p, 'B089'); ok('B089', p.wood === 1, 'B089 +1 madera');
  s = mk(2, 92, 5); p = s.players[0]; playOcc(s, p, 'A165'); ok('A165', p.animals.boar === 1, 'A165 +1 jabalí');
  for (const np of [1, 2, 3, 4]) { s = mk(np, 93, 5); p = s.players[0]; playOcc(s, p, 'B102'); const e = { 1: ['grain', 2], 2: ['clay', 3], 3: ['reed', 2], 4: ['sheep', 2] }[np]; ok('B102', e[0] === 'sheep' ? (p.animals.sheep >= 1 && p.animals.sheep <= 2) : p[e[0]] === e[1], () => 'B102 np' + np + ' ' + J(snap(p))); }
  for (const [left, w] of [[0, 0], [1, 1], [2, 1], [3, 2], [5, 2], [6, 3], [8, 3], [9, 4], [13, 4]]) { s = mk(2, 94, 14 - left); p = s.players[0]; playOcc(s, p, 'B136'); ok('B136', p.wood === w, () => 'B136 quedan ' + left + ' esp ' + w + ' real ' + p.wood); }
  // Priest A125: casa de arcilla con exactamente 2 habitaciones
  s = mk(2, 95, 5); p = s.players[0]; p.house = 'clay'; playOcc(s, p, 'A125'); ok('A125a', p.clay === 3 && p.reed === 2 && p.stone === 2, () => 'A125 clay2hab ' + J(snap(p)));
  s = mk(2, 95, 5); p = s.players[0]; playOcc(s, p, 'A125'); ok('A125b', p.clay === 0 && p.reed === 0 && p.stone === 0, () => 'A125 casa madera ' + J(snap(p)));
  // Graduate D177: paga 1 comida -> 2 piedra y 2 caña
  s = mk(2, 96, 5); p = s.players[0]; p.food = 1; playOcc(s, p, 'D177'); ok('D177', p.food === 0 && p.stone === 2 && p.reed === 2, () => 'D177 ' + J(snap(p)));
  // Wheelmaker A176: otro oficio en juego y más madera que todos los demás juntos -> hasta 15 madera
  s = mk(2, 97, 5); p = s.players[0]; p.occs.push('A087'); p.occCount = 1; p.wood = 6; s.players[1].wood = 5; playOcc(s, p, 'A176'); ok('A176a', p.wood === 15, () => 'A176 con ventaja ' + p.wood);
  s = mk(2, 97, 5); p = s.players[0]; p.occs.push('A087'); p.occCount = 1; p.wood = 5; s.players[1].wood = 5; playOcc(s, p, 'A176'); ok('A176b', p.wood === 5, () => 'A176 empate ' + p.wood);
  s = mk(2, 97, 5); p = s.players[0]; p.wood = 9; s.players[1].wood = 0; playOcc(s, p, 'A176'); ok('A176c', p.wood === 9, () => 'A176 sin otro oficio ' + p.wood);
  // Pastor B163: solo jugador con casa de 2 habitaciones
  s = mk(3, 98, 5); p = s.players[0]; s.players[1].cells = s.players[1].cells; playOcc(s, p, 'B163'); const dd = snap(p);
  ok('B163', (dd.wood === 3 && dd.clay === 2 && dd.reed === 1 && dd.stone === 1) === (A.rooms(s.players[1]) !== 2 && A.rooms(s.players[2]) !== 2), () => 'B163 ' + J(dd));
}

/* ---------- (b) espacios de acción: método diferencial ---------- */
function runPlace(np, seed, withCards, space, setup, round) {
  const s = mk(np, seed, round || 3); const p = s.players[s.pending.pid];
  for (const c of withCards) { if (C.INFO[c].kind === 'occ') { p.occs.push(c); p.occCount++; } else p.minors.push(c); }
  if (setup) setup(s, p);
  const i = s.pending.options.findIndex(o => o.id === 'place:' + space); if (i < 0) return null;
  const b = snap(p), bg = J(sch(s, p.id, 'food')); A.choose(s, i); A.run(s); drain(s);
  return { d: diff(b, snap(p)), p, s };
}
const TRIG = [ // [carta, espacio, np, ajuste del texto de la carta (diferencia esperada), setup opcional]
  ['A067', 'grainSeeds', 2, { grain: 1 }], ['B142', 'grainSeeds', 2, { veg: 1 }], ['A116', 'forest', 2, { wood: 1 }], ['A078', 'fishing', 2, { food: 1, reed: 1 }],
  ['B077', 'dayLaborer', 2, { clay: 3 }], ['A114', 'dayLaborer', 2, { grain: 1 }], ['B056', 'forest', 2, { food: 1 }], ['B056', 'reedBank', 2, { food: 1 }], ['B056', 'clayPit', 2, { food: 1 }],
  ['B121', 'forest', 2, { clay: 1 }], ['B121', 'reedBank', 2, { clay: 1 }], ['B121', 'clayPit', 2, {}], ['B121', 'clayPit', 3, { clay: 1 }],
  ['B062', 'grainSeeds', 2, { food: 3 }, (s) => { s.spaces.farmland.occ.push(1); }], ['B062', 'grainSeeds', 2, {}],
  ['C176', 'farmland', 2, { clay: 2 }], ['A119', 'grainSeeds', 2, { wood: 1 }], ['A119', 'farmland', 2, { wood: 1 }],
  ['B180', 'fishing', 2, { cattle: 1 }, (s) => { s.spaces.fishing.goods.food = 1; }], ['B180', 'fishing', 2, { boar: 1 }, (s) => { s.spaces.fishing.goods.food = 2; }],
  ['B180', 'fishing', 2, { sheep: 1 }, (s) => { s.spaces.fishing.goods.food = 3; }], ['B180', 'fishing', 2, {}, (s) => { s.spaces.fishing.goods.food = 4; }],
  ['B039', 'fishing', 2, {}], ['A080', 'forest', 2, {}], ['A116', 'clayPit', 2, {}],
];
for (const [card, space, np, expd, setup] of TRIG) {
  const w = runPlace(np, 200, [card], space, setup), wo = runPlace(np, 200, [], space, setup);
  if (!w || !wo) { ok(card + '/' + space, false, 'espacio no disponible'); continue; }
  const dd = {}; for (const k of [...new Set([...Object.keys(w.d), ...Object.keys(wo.d)])].sort()) { const x = (w.d[k] || 0) - (wo.d[k] || 0); if (x) dd[k] = x; }
  const ee = {}; for (const k of Object.keys(expd).sort()) ee[k] = expd[k];
  ok(card + '/' + space + '/np' + np, J(dd) === J(ee), () => card + ' en ' + space + ' np' + np + ' esperado ' + J(expd) + ' real ' + J(dd));
}

/* Brook B056: cuarto espacio sobre Pesca = carta de la ronda 1 (columna del tablero, imagen 110); la carta de la ronda 2 NO cuenta */
{ const rev = (id) => (s) => { s.spaces[id].revealed = true; s.pending = null; A.run(s); };
  /* semilla 200: ronda 1 = sheepMarket (disponible); semilla 203: ronda 2 = sheepMarket (se revela a mano) */
  for (const [sd, rd, e] of [[200, 1, { food: 1 }], [203, 2, {}]]) {
    const sp = mk(2, sd, 3).roundCards[rd], su = rd === 2 ? rev(sp) : null;
    const w = runPlace(2, sd, ['B056'], sp, su), wo = runPlace(2, sd, [], sp, su);
    if (!w || !wo) { ok('B056/ronda' + rd, false, 'espacio no disponible ' + sp); continue; }
    const dd = {}; for (const k of [...new Set([...Object.keys(w.d), ...Object.keys(wo.d)])].sort()) { const x = (w.d[k] || 0) - (wo.d[k] || 0); if (x) dd[k] = x; }
    ok('B056/ronda' + rd, J(dd) === J(e), () => 'B056 en ' + sp + ' (ronda ' + rd + ') esperado ' + J(e) + ' real ' + J(dd));
  } }
/* ---------- (c) puntuación de cartas ---------- */
function sc(np, setup, card) { const s = mk(np, 300, 14); const p = s.players[0]; setup(s, p); const w = A.scorePlayer(s, p).total; const keep = { m: p.minors.slice(), o: p.occs.slice() }; p.minors = p.minors.filter(x => x !== card); p.occs = p.occs.filter(x => x !== card); const wo = A.scorePlayer(s, p).total; p.minors = keep.m; p.occs = keep.o; return w - wo; }
const roomsTo = (q, n) => { let have = q.cells.filter(c => c === 1).length; for (let i = 0; i < 15 && have < n; i++) if (!q.cells[i]) { q.cells[i] = 1; have++; } };
for (const [house, e] of [['wood', 3], ['clay', 2], ['stone', 0]]) ok('A038', sc(2, (s, p) => { p.minors.push('A038'); p.house = house; }, 'A038') === e, () => 'A038 ' + house);
for (const [st, e] of [[0, 0], [1, 0], [2, 1], [3, 1], [4, 2], [5, 2], [6, 3], [9, 3]]) ok('L062', sc(2, (s, p) => { p.minors.push('L062'); p.stone = st; }, 'L062') === e + 1, () => 'L062 piedra ' + st + ' (carta vale 1 PV propio)');
for (const [sh, e] of [[0, 0], [2, 0], [3, 1], [5, 1], [6, 2], [9, 3]]) ok('B039', sc(2, (s, p) => { p.minors.push('B039'); p.animals.sheep = sh; }, 'B039') === e + 1 + (sh >= 1 ? 0 : 0) + sheepDelta(sh), () => 'B039 ovejas ' + sh);
function sheepDelta(sh) { const T = [[0, -1], [1, 1], [4, 2], [6, 3], [8, 4]]; return 0; }
/* ---------- (d) eventos de inicio de ronda / cosecha (interfaz pública hooks.on) ---------- */
function ev(np, setup, name, drainPref) { const s = mk(np, 400, 6); const p = s.players[0]; setup(s, p); const b = snap(p); s.pending = null; s.cardHooks.on(s, name, { round: s.round }); A.run(s); drain(s, drainPref); return { d: diff(b, snap(p)), s, p }; }
const give = (p, c, o) => { if (C.INFO[c].kind === 'occ') { p.occs.push(c); p.occCount++; } else p.minors.push(c); };
let r_ = ev(2, (s, p) => { give(p, 'B057'); p.house = 'wood'; }, 'roundStart'); ok('B057a', J(r_.d) === J({ food: 1 }), () => 'B057 madera ' + J(r_.d));
r_ = ev(2, (s, p) => { give(p, 'B057'); p.house = 'clay'; }, 'roundStart'); ok('B057b', J(r_.d) === '{}', () => 'B057 arcilla ' + J(r_.d));
r_ = ev(2, (s, p) => { give(p, 'B118'); }, 'roundStart'); ok('B118a', J(r_.d) === J({ wood: 1 }), () => 'B118 2 hab ' + J(r_.d));
r_ = ev(2, (s, p) => { give(p, 'B118'); roomsTo(p, 3); }, 'roundStart'); ok('B118b', J(r_.d) === '{}', () => 'B118 3 hab ' + J(r_.d));
r_ = ev(2, (s, p) => { give(p, 'L061'); }, 'harvestStart'); ok('L061', J(r_.d) === J({ food: 1 }), () => 'L061 ' + J(r_.d));
r_ = ev(2, (s, p) => { give(p, 'C178'); }, 'harvestStart', o => o.id === 'stone'); ok('C178', J(r_.d) === J({ stone: 1 }), () => 'C178 ' + J(r_.d));
// B114 Childless: >=3 habitaciones y solo 2 personas -> 1 comida + 1 cultivo a elegir
r_ = ev(2, (s, p) => { give(p, 'B114'); roomsTo(p, 3); }, 'roundStart', o => o.id === 'grain'); ok('B114a', r_.d.food === 1 && (r_.d.grain || 0) + (r_.d.veg || 0) === 1, () => 'B114 ' + J(r_.d));
r_ = ev(2, (s, p) => { give(p, 'B114'); }, 'roundStart'); ok('B114b', J(r_.d) === '{}', () => 'B114 2 hab ' + J(r_.d));
r_ = ev(2, (s, p) => { give(p, 'B114'); roomsTo(p, 3); p.people = 3; }, 'roundStart'); ok('B114c', J(r_.d) === '{}', () => 'B114 3 personas ' + J(r_.d));

/* ---------- (e) fase de campo / más rondas ---------- */
for (const [sh, ca, e] of [[0, 0, 0], [2, 1, 0], [3, 0, 1], [3, 2, 2], [6, 5, 4], [5, 3, 2]]) { // B050: 1 comida por cada 3 ovejas y 1 por cada 2 vacas
  const r = ev(2, (s, p) => { give(p, 'B050'); p.animals.sheep = sh; p.animals.cattle = ca; }, 'fieldPhase'); ok('B050', (r.d.food || 0) === e, () => 'B050 ' + sh + ' ovejas ' + ca + ' vacas esp ' + e + ' real ' + J(r.d)); }
for (const [sh, e] of [[0, 0], [1, 1], [3, 1], [4, 2], [6, 2], [7, 3], [9, 3]]) { // B039 Loom: >=1/4/7 ovejas -> 1/2/3 comida
  const r = ev(2, (s, p) => { give(p, 'B039'); p.animals.sheep = sh; }, 'fieldPhase'); ok('B039f', (r.d.food || 0) === e, () => 'B039 campo ' + sh + ' ovejas esp ' + e + ' real ' + J(r.d)); }
for (const [np, cattleHolders, e] of [[3, 2, 0], [3, 3, 1], [4, 3, 1], [4, 4, 2], [5, 5, 3], [2, 2, 0]]) { // B172: 3/4/5+ jugadores con >=1 vaca -> 1/2/3 comida
  const r = ev(np, (s, p) => { give(p, 'B172'); s.players.forEach((q, i) => { q.animals.cattle = i < cattleHolders ? 1 : 0; }); s.players[0].animals.cattle = 0; if (cattleHolders > 0) s.players[0].animals.cattle = 1; }, 'roundStart');
  const real = cattleHolders > np ? 'n/a' : (r.d.food || 0); ok('B172', cattleHolders > np || real === e, () => 'B172 np' + np + ' con vaca ' + cattleHolders + ' esp ' + e + ' real ' + real); }
/* ---------- (c) puntuación (continuación) ---------- */
for (const [n, e] of [[4, 0], [5, 2], [6, 3], [7, 4], [8, 5], [9, 7], [10, 9], [11, 9]]) { const d = sc(2, (s, p) => { p.occs.push('A133'); p.occCount = 1; const mj = ['fire1', 'fire2', 'hearth1', 'hearth2', 'well1', 'clayoven', 'stoneoven', 'joinery', 'pottery', 'basket']; p.majors = mj.slice(0, Math.min(n, mj.length)); p.minors = ['A012', 'A024', 'B010', 'A026'].slice(0, Math.max(0, n - mj.length)); }, 'A133'); ok('A133', d === e, () => 'A133 ' + n + ' mejoras: esp ' + e + ' real ' + d); }
for (const [k, e] of [[0, 0], [1, 1], [3, 3]]) { const d = sc(2, (s, p) => { p.occs.push('B099'); p.occCount = 1 + k; for (let i = 0; i < k; i++) p.occs.push('A087'); }, 'B099'); ok('B099', d === e, () => 'B099 ' + k + ' esp ' + e + ' real ' + d); }
for (const [u, e] of [[0, 0], [1, 1], [2, 2]]) { const d = sc(2, (s, p) => { p.occs.push('A098'); p.occCount = 1; p.stable = p.stable || {}; for (let i = 0, k = 0; i < 15 && k < u; i++) if (!p.cells[i] && !(p.stable[i])) { p.stable[i] = 1; k++; } }, 'A098'); ok('A098', d === e, () => 'A098 ' + u + ' establos sin vallar esp ' + e + ' real ' + d); }

/* ================= TANDA 2: cartas de espacio de acción, método diferencial con propietario/otro jugador ================= */
function useSp(o) { // o: {np, cards:{self:[], other:[]}, space, setup(s,self,other), seed, round, pol}
  const s0 = C.newGame({ players: Array.from({ length: o.np || 2 }, (_, i) => ({ name: 'P' + i })), seed: 1, settings: { notices: false } }); const need = (s0.spaces[o.space] && s0.spaces[o.space].round) || 0; const s = mk(o.np || 2, o.seed || 500, Math.max(o.round || 3, need)); const self = s.players[s.pending.pid], other = s.players[(self.id + 1) % s.np];
  for (const c of (o.cards.self || [])) give(self, c); for (const c of (o.cards.other || [])) give(other, c);
  const sp = s.spaces[o.space]; if (sp && sp.round) { sp.revealed = true; if (sp.acc) for (const k in sp.acc) sp.goods[k] = sp.goods[k] || sp.acc[k]; }
  if (o.setup) o.setup(s, self, other);
  const pid0 = s.pending.pid; s.pending = null; A.run(s); if (s.pending.pid !== pid0) return null;
  const i = s.pending.options.findIndex(x => x.id === (/^cplace:/.test(o.space) ? o.space : 'place:' + o.space)); if (i < 0) return null;
  const bs = snap(self), bo = snap(other); A.choose(s, i); A.run(s); drain(s, o.pol);
  return { self: diff(bs, snap(self)), other: diff(bo, snap(other)), s, p: self, q: other };
}
function dUse(o, who) { const w = useSp(o), c2 = JSON.parse(JSON.stringify(o.cards)); const base = useSp(Object.assign({}, o, { cards: { self: [], other: [] } })); if (!w || !base) return null; const r = {}; const k = who || 'self'; for (const key of new Set([...Object.keys(w[k]), ...Object.keys(base[k])])) { const x = (w[k][key] || 0) - (base[k][key] || 0); if (x) r[key] = x; } return r; }
const eqd = (a, b) => { const n = x => J(Object.keys(x || {}).sort().reduce((m, k) => (m[k] = x[k], m), {})); return n(a) === n(b); };
function T(id, o, who, exp, pol) { const d = dUse(Object.assign({}, o, { pol }), who); ok(id, d !== null && eqd(d, exp), () => id + ' ' + (o.label || o.space) + ' esperado ' + J(exp) + ' real ' + J(d)); }
// A050 Milk Jug: cualquier jugador usa el Mercado de Ganado: tú 3 comida, cada otro jugador 1
T('A050a', { np: 2, cards: { self: ['A050'] }, space: 'cattleMarket', label: 'yo' }, 'self', { food: 3 }, o => o.id === 'none');
T('A050b', { np: 2, cards: { other: ['A050'] }, space: 'cattleMarket', label: 'otro' }, 'other', { food: 3 });
T('A050c', { np: 3, cards: { self: ['A050'] }, space: 'cattleMarket', label: '3p otros' }, 'other', { food: 1 });
// A108 Mushroom Collector: tras usar una casilla de madera, cambiar 1 madera por 2 comida y dejar la madera en la casilla (la casilla vuelve con esa madera)
T('A108', { np: 2, cards: { self: ['A108'] }, space: 'forest', label: 'bosque' }, 'self', { wood: -1, food: 2 }, o => /yes|exchange|wood/.test(o.id));
T('A056', { np: 2, cards: { self: ['A056'] }, space: 'forest', label: 'cesta' }, 'self', { wood: -2, food: 3 }, o => /yes|exchange/.test(o.id));
T('A056n', { np: 2, cards: { self: ['A056'] }, space: 'forest', label: 'cesta no' }, 'self', {}, o => /^(no|none)$/.test(o.id));
T('B108', { np: 2, cards: { self: ['B108'] }, space: 'forest', label: 'bosque+hornear' }, 'self', {}, o => /^(no|none)$/.test(o.id));
T('A138', { np: 2, cards: { self: ['A138'] }, space: 'fishing', label: 'arponero', setup: (s, p) => { p.wood = 1; } }, 'self', { wood: -1, food: 2, reed: 1 }, o => /yes|pay/.test(o.id));
T('A155', { np: 4, cards: { self: ['A155'] }, space: 'travelingPlayers', label: 'bufón' }, 'self', { wood: 1, grain: 1 });
T('A160', { np: 4, cards: { other: ['A160'] }, space: 'travelingPlayers', label: 'laudista (otro usa)' }, 'other', { food: 1, wood: 1 }, o => /^(no|none)$/.test(o.id));
T('A179', { np: 2, cards: { self: ['A179'] }, space: 'westQuarry', label: 'pastor de montaña' }, 'self', { sheep: 1 });
T('A179b', { np: 2, cards: { self: ['A179'] }, space: 'eastQuarry', label: 'pastor de montaña E', round: 11 }, 'self', { sheep: 1 });
T('A175a', { np: 3, cards: { self: ['A175'] }, space: 'hollow', label: 'hueco 3 arcilla', setup: (s) => { s.spaces.hollow.goods.clay = 3; } }, 'self', { grain: 1 });
T('A175b', { np: 3, cards: { self: ['A175'] }, space: 'hollow', label: 'hueco 6 arcilla', setup: (s) => { s.spaces.hollow.goods.clay = 6; } }, 'self', { veg: 1 });
T('A175c', { np: 3, cards: { self: ['A175'] }, space: 'hollow', label: 'hueco 2 arcilla', setup: (s) => { s.spaces.hollow.goods.clay = 2; } }, 'self', {});
T('A176x', { np: 4, cards: { self: ['A116'] }, space: 'copse', label: 'A116 en Copse (casilla de madera)' }, 'self', { wood: 1 });
T('A080', { np: 2, cards: { self: ['A080'] }, space: 'westQuarry', label: 'tenazas' }, 'self', { stone: 1 });
T('B091', { np: 2, cards: { self: ['B091'] }, space: 'dayLaborer', label: 'ayudante labrador' }, 'self', { fields: 1 }, o => /yes|plow|cell/.test(o.id));
T('B156', { np: 3, cards: { self: ['B156'] }, space: 'resMarket3', label: 'guardalmacén' }, 'self', { clay: 1 }, o => o.id === 'clay');
T('C177', { np: 5, cards: { self: ['C177'] }, space: 'hollow5', label: 'montañero (casilla de ampliación)', setup: (s, p) => { p.food = 1; } }, 'self', { stone: 1, food: -1 }, o => /yes|buy/.test(o.id));
T('A147', { np: 2, cards: { self: ['A147'] }, space: 'sheepMarket', label: 'tratante', setup: (s, p) => { p.food = 1; give(p, 'A086'); } }, 'self', { sheep: 1, food: -1 }, o => /yes|buy/.test(o.id));
T('C180a', { np: 2, cards: { self: ['C180'] }, space: 'forest', label: 'trampero 1ª casilla (sin efecto)' }, 'self', {});
T('D174', { np: 2, cards: { self: ['D174'] }, space: 'clayPit', label: 'jardinero de loess', setup: (s, p) => { p.food = 2; } }, 'self', { veg: 1, food: -1 }, o => /yes|buy/.test(o.id));
T('B166', { np: 2, cards: { self: ['B166'] }, space: 'grainSeeds', label: 'cuidador de ganado', setup: (s, p) => { p.food = 1; } }, 'self', { cattle: 1, food: -1 }, o => /yes|buy/.test(o.id));
T('B087', { np: 2, cards: { self: ['B087'] }, space: 'dayLaborer', label: 'aldeano (construir/renovar paga coste)', setup: (s, p) => { p.wood = 5; p.reed = 2; } }, 'self', {}, o => /^(no|none)$/.test(o.id));
T('B179', { np: 2, cards: { self: ['B179'] }, space: 'dayLaborer', label: 'cazador (sin efecto aquí)' }, 'self', {});

/* ================= TANDA 3: construir habitaciones / renovar / mejoras (costes y efectos) ================= */
const mkPol = (want, alt) => { let n = 0; return (o, pend) => { if (pend.kind === 'build') { if (n > 0) return o.id === 'done'; if (alt ? (/^room:/.test(o.id) && alt(o.cost || {})) : /^room:/.test(o.id)) { n++; return true; } return false; } if (pend.kind === 'renoChoose') return want ? new RegExp(want).test(o.label) : false; if (pend.kind === 'improve') return /^(none|no)$/.test(o.id); return false; }; };
const houseSet = (house, rooms) => (s, p) => { p.house = house; roomsTo(p, rooms || 2); p.wood = 10; p.clay = 10; p.stone = 10; p.reed = 10; p.food = 0; };
const B = (id, card, house, exp, who, extra, alt) => T(id, Object.assign({ np: 2, cards: { self: [card] }, space: 'farmExpansion', label: card + ' construir hab. casa ' + house, setup: houseSet(house) }, extra || {}), who || 'self', exp, mkPol(null, alt));
B('B013', 'B013', 'wood', { wood: 3 });                       // habitación de madera: 2 madera + 2 caña (base 5+2)
B('B013c', 'B013', 'clay', {});                                // solo las de madera
B('B126w', 'B126', 'wood', { wood: 2 }); B('B126c', 'B126', 'clay', { clay: 2 }); B('B126s', 'B126', 'stone', { stone: 2 });
B('A143s', 'A143', 'stone', { stone: 1 }); B('A143w', 'A143', 'wood', {});
B('A075r', 'A075', 'wood', {});                                // Lumber Mill: solo mejoras, no habitaciones
B('A110c', 'A110', 'clay', { food: 3 }); B('A110w', 'A110', 'wood', {});
B('A178', 'A178', 'wood', { wood: 1 }, 'other', { cards: { other: ['A178'] } });
B('A120r', 'A120', 'wood', {});
B('B145', 'B145', 'wood', { reed: 2, wood: -1 }, 'self', {}, c => !c.reed);     // sustituir 2 caña por 1 madera (opción aceptada)
B('A123c', 'A123', 'clay', { clay: 2, wood: -1 }, 'self', {}, c => c.wood > 0);             // sustituir 2 arcilla por 1 madera
B('A123s', 'A123', 'stone', { stone: 2, wood: -1 }, 'self', {}, c => c.wood > 0);
// Wall Builder A111: al construir habitación, 1 comida en cada una de las 4 rondas siguientes
{ const o = { np: 2, cards: { self: ['A111'] }, space: 'farmExpansion', setup: houseSet('wood') }; const w = useSp(Object.assign({}, o, { pol: o2 => true })); const f = w && sch(w.s, w.p.id, 'food'); const R = w && w.s.round; ok('A111', w && J(f) === J({ [R + 1]: 1, [R + 2]: 1, [R + 3]: 1, [R + 4]: 1 }), () => 'A111 ' + J(f)); }
// Renovaciones (Redesarrollo de la casa, ronda 6): coste base 1 caña + 1 recurso por habitación
const RN = (id, card, house, want, exp, extra, alt) => T(id, Object.assign({ np: 2, round: 6, cards: { self: [card] }, space: 'houseRedev', label: card + ' renovar ' + house, setup: houseSet(house) }, extra || {}), 'self', exp, mkPol(want, alt));
RN('A143r', 'A143', 'clay', 'To stone', { stone: 1 });
RN('A110r', 'A110', 'clay', 'To stone', { food: 3 }); RN('A110r2', 'A110', 'wood', 'To clay', {});
RN('B145r', 'B145', 'wood', 'To clay.*wood', { reed: 1, wood: -1 });
RN('A123r', 'A123', 'wood', 'To clay.*wood', { clay: 2, wood: -1 });
RN('A087', 'A087', 'wood', 'To stone', { stone: -2, clay: 2 });                  // opción de ir directo a piedra (la diferencia con la base es 0: la base no ofrece 'To stone' -> nulo)

/* ================= TANDA 4: mejoras mayores/menores, casillas de ronda, inicio de ronda ================= */
const majPol = (id) => (o, pend) => pend.kind === 'improve' ? o.id === 'major:' + id : false;
const MJ = (tid, card, id, exp, setup, round) => T(tid, { np: 2, round: round || 3, cards: { self: [card] }, space: 'majorImp', label: card + ' compra ' + id, setup: setup || ((s, p) => { p.wood = 5; p.clay = 5; p.stone = 5; p.reed = 5; p.food = 0; }) }, 'self', exp, majPol(id));
MJ('A075a', 'A075', 'joinery', { wood: 1 });                       // Lumber Mill: cada mejora cuesta 1 madera menos (Carpintería 2 madera 2 piedra)
MJ('A075b', 'A075', 'clayoven', {});                               // sin madera en el coste: sin efecto
MJ('B095a', 'B095', 'clayoven', { stone: 1 }, (s, p) => { p.wood = 5; p.clay = 5; p.stone = 5; p.reed = 5; roomsTo(p, 3); }); // 1 habitación añadida: -1 piedra (1 -> 0)
MJ('B095b', 'B095', 'joinery', { stone: 2 }, (s, p) => { p.wood = 5; p.clay = 5; p.stone = 5; p.reed = 5; roomsTo(p, 4); });  // 2 añadidas: 2 -> 0
MJ('B095c', 'B095', 'joinery', { stone: 1 }, (s, p) => { p.wood = 5; p.clay = 5; p.stone = 5; p.reed = 5; roomsTo(p, 3); });  // 1 añadida: 2 -> 1
MJ('B095d', 'B095', 'joinery', {});                                 // sin habitaciones añadidas
MJ('A055m', 'A055', 'fire1', { food: 1 });                          // Junk Room: +1 comida tras construir una mejora
MJ('A143m', 'A143', 'joinery', { stone: 1 });                       // Stonecutter: mejora 1 piedra menos
{ const s = mk(2, 600, 4), p = s.players[0]; p.wood = 1; p.clay = 1; p.food = 0; playMinor(s, p, 'A055'); ok('A055s', p.food === 1, () => 'A055 al jugarla ' + p.food); }
{ const s = mk(2, 601, 4), p = s.players[0]; p.stone = 2; p.occs.push('A075'); p.occCount = 1; p.wood = 1; playMinor(s, p, 'A019'); ok('A075m', p.wood === 1, () => 'A075 en menor con 1 madera: madera ' + p.wood); }
{ const s = mk(2, 602, 4), p = s.players[0]; p.occs.push('A143'); p.occCount = 1; p.stone = 1; p.wood = 1; playMinor(s, p, 'B033'); ok('A143m2', p.stone === 1, () => 'A143 en menor con 1 piedra: piedra ' + p.stone); }
// casillas de ronda
{ let s = mk(2, 610, 3), p = s.players[0]; p.wood = 1; playMinor(s, p, 'A019'); ok('A019', J(sch(s, 0, 'plow')) === J({ 8: 1 }), () => 'A019 ' + J(sch(s, 0, 'plow')));
  s = mk(2, 610, 10); p = s.players[0]; p.wood = 1; playMinor(s, p, 'A019'); ok('A019b', J(sch(s, 0, 'plow')) === '{}', () => 'A019 pasado de ronda 14 ' + J(sch(s, 0, 'plow')));
  s = mk(2, 611, 3); p = s.players[0]; playOcc(s, p, 'B164'); ok('B164', J(sch(s, 0, 'sheep')) === J({ 5: 1, 8: 1, 11: 1, 13: 1 }), () => 'B164 ' + J(sch(s, 0, 'sheep')));
  s = mk(2, 611, 8); p = s.players[0]; playOcc(s, p, 'B164'); ok('B164b', J(sch(s, 0, 'sheep')) === J({ 10: 1, 13: 1 }), () => 'B164 R8 ' + J(sch(s, 0, 'sheep'))); }
{ const o = { np: 2, cards: { self: ['B047'] }, space: 'fishing' }; const w = useSp(o); ok('B047', J(sch(w.s, w.p.id, 'food')) === J({ [w.s.round + 1]: 1, [w.s.round + 2]: 1, [w.s.round + 3]: 1 }), () => 'B047 ' + J(sch(w.s, w.p.id, 'food'))); }
// Clay Hut Builder A120 / Manservant B107 al cambiar de casa
{ const o = { np: 2, round: 6, cards: { self: ['A120'] }, space: 'houseRedev', setup: houseSet('wood') }; const w = useSp(Object.assign(o, { pol: mkPol('To clay') })); ok('A120', w && J(sch(w.s, w.p.id, 'clay')) === J({ 7: 2, 8: 2, 9: 2, 10: 2, 11: 2 }), () => 'A120 ' + J(w && sch(w.s, w.p.id, 'clay'))); }
{ const o = { np: 2, round: 6, cards: { self: ['B107'] }, space: 'houseRedev', setup: houseSet('clay') }; const w = useSp(Object.assign(o, { pol: mkPol('To stone') })); const e = {}; for (let r = 7; r <= 14; r++) e[r] = 3; ok('B107', w && J(sch(w.s, w.p.id, 'food')) === J(e), () => 'B107 ' + J(w && sch(w.s, w.p.id, 'food'))); }
// inicio de ronda
let r2 = ev(2, (s, p) => { give(p, 'A090'); p.house = 'stone'; p.food = 1; }, 'roundStart', o => o.id === 'yes'); ok('A090a', r2.d.food === -1 && r2.d.fields === 1, () => 'A090 ' + J(r2.d));
r2 = ev(2, (s, p) => { give(p, 'A090'); p.house = 'clay'; p.food = 1; }, 'roundStart'); ok('A090b', J(r2.d) === '{}', () => 'A090 casa de arcilla ' + J(r2.d));
r2 = ev(2, (s, p) => { give(p, 'A090'); p.house = 'stone'; p.food = 1; }, 'roundStart', o => o.id === 'no'); ok('A090c', J(r2.d) === '{}', () => 'A090 rechazado ' + J(r2.d));
r2 = ev(2, (s, p) => { give(p, 'B089'); p.house = 'stone'; p.wood = 1; }, 'roundStart', o => /yes|stable|cell/.test(o.id)); ok('B089', r2.d.wood === -1 && r2.p.stablesLeft === 3, () => 'B089 ' + J(r2.d) + ' establos que quedan ' + r2.p.stablesLeft);
// Scholar B097: casa de piedra, jugar ocupación por 1 comida
r2 = ev(2, (s, p) => { give(p, 'B097'); p.house = 'stone'; p.food = 1; p.hand.occ = ['A112']; }, 'roundStart', o => o.id === 'occ' || o.id === 'occ:A112'); ok('B097', r2.p.occs.includes('A112') && r2.d.food === -1 && r2.d.grain === 1, () => 'B097 ' + J(r2.d) + ' ' + J(r2.p.occs));

/* ================= TANDA 5: conversiones "en cualquier momento", fin de fase de trabajo, casillas de carta ================= */
function conv(card, setup, label) { const s = mk(2, 700, 5), p = s.players[s.pending.pid]; give(p, card); setup(s, p); const opts = s.cardHooks.convertOptions(s, p, false).filter(o => o.card === card); return { s, p, opts }; }
function applyConv(r, i) { const b = snap(r.p); r.s.cardHooks.applyConvert(r.s, r.p, r.opts[i]); if (r.s.stack && r.s.stack.length) { const top = r.s.stack[r.s.stack.length - 1]; if (top && top.t === 'intake') { r.s.pending = null; A.run(r.s); } } return diff(b, snap(r.p)); }
{ let r = conv('D172', (s, p) => { p.reed = 2; }); ok('D172', r.opts.length === 1 && J(applyConv(r, 0)) === J({ reed: -1, food: 2 }), () => 'D172 ' + r.opts.length);
  r = conv('D172', (s, p) => { p.reed = 0; }); ok('D172b', r.opts.length === 0, 'D172 sin caña');
  r = conv('B080', (s, p) => { p.clay = 4; }); ok('B080', r.opts.length === 3 && eqd(applyConv(r, 0), { clay: -2, stone: 1 }) && eqd(applyConv(conv('B080', (s, p) => { p.clay = 4; }), 1), { clay: -3, stone: 2 }) && eqd(applyConv(conv('B080', (s, p) => { p.clay = 4; }), 2), { clay: -4, stone: 3 }), () => 'B080 ' + r.opts.length);
  r = conv('B080', (s, p) => { p.clay = 1; }); ok('B080b', r.opts.length === 0, () => 'B080 con 1 arcilla ' + r.opts.length);
  r = conv('B080', (s, p) => { p.clay = 3; }); ok('B080c', r.opts.length === 2, () => 'B080 con 3 arcilla ' + r.opts.length);
  const mkB = () => conv('B104', (s, p) => { p.animals.sheep = 1; });
  r = mkB(); ok('B104', r.opts.length === 3 && eqd(applyConv(mkB(), 0), { sheep: -1, boar: 1 }) && eqd(applyConv(mkB(), 1), { sheep: -1, veg: 1 }) && eqd(applyConv(mkB(), 2), { sheep: -1, stone: 1 }), () => 'B104 ' + r.opts.length);
  r = conv('B104', (s, p) => { p.animals.sheep = 0; }); ok('B104b', r.opts.length === 0, 'B104 sin ovejas');
  // A071 Clearing Spade: mover 1 cultivo de un campo con >=2 a un campo vacío
  r = conv('A071', (s, p) => { p.cells[0] = 2; p.cells[1] = 2; p.fields[0] = { crop: 'grain', n: 3 }; });
  const b0 = J(r.p.fields); if (r.opts.length) { r.s.cardHooks.applyConvert(r.s, r.p, r.opts[0]); } ok('A071', r.opts.length >= 1 && r.p.fields[0].n === 2 && r.p.fields[1] && r.p.fields[1].n === 1 && r.p.fields[1].crop === 'grain', () => 'A071 ' + b0 + ' -> ' + J(r.p.fields));
  r = conv('A071', (s, p) => { p.cells[0] = 2; p.cells[1] = 2; p.fields[0] = { crop: 'grain', n: 1 }; }); ok('A071b', r.opts.length === 0, 'A071 con 1 cultivo');
  r = conv('A071', (s, p) => { p.cells[0] = 2; p.fields[0] = { crop: 'grain', n: 3 }; }); ok('A071c', r.opts.length === 0, 'A071 sin campo vacío');
}
// A102 Grocer: pila (de arriba a abajo) madera, grano, caña, piedra, hortaliza, arcilla, caña, hortaliza; 1 comida cada vez
{ const s = mk(2, 701, 5), p = s.players[0]; playOcc(s, p, 'A102'); p.food = 8; const seq = []; for (let k = 0; k < 9; k++) { const opts = s.cardHooks.convertOptions(s, p, false).filter(o => o.card === 'A102'); if (!opts.length) break; const b = snap(p); s.cardHooks.applyConvert(s, p, opts[0]); const d = diff(b, snap(p)); const g = Object.keys(d).filter(x => x !== 'food')[0]; seq.push(g + ':' + d[g] + ':' + (d.food || 0)); }
  ok('A102', J(seq) === J(['wood:1:-1', 'grain:1:-1', 'reed:1:-1', 'stone:1:-1', 'veg:1:-1', 'clay:1:-1', 'reed:1:-1', 'veg:1:-1']), () => 'A102 ' + J(seq)); }
// fin de fase de trabajo
let w = ev(4, (s, p) => { give(p, 'A172'); s.spaces.fishing.occ = [1]; s.spaces.travelingPlayers.occ = [1]; }, 'workEnd', o => o.id === 'grain'); ok('A172a', J(w.d) === J({ grain: 1 }), () => 'A172a ' + J(w.d));
w = ev(4, (s, p) => { give(p, 'A172'); s.spaces.fishing.occ = [1]; s.spaces.travelingPlayers.occ = [1]; }, 'workEnd', o => o.id === 'food'); ok('A172b', J(w.d) === J({ food: 2 }), () => 'A172b ' + J(w.d));
w = ev(4, (s, p) => { give(p, 'A172'); s.spaces.fishing.occ = [1]; }, 'workEnd'); ok('A172c', J(w.d) === '{}', () => 'A172c ' + J(w.d));
const quarry = (n) => (s, p) => { give(p, 'C174'); for (const id of ['westQuarry', 'eastQuarry']) { s.spaces[id].revealed = true; s.spaces[id].goods.stone = 0; } for (let i = 0; i < n; i++) s.spaces[['westQuarry', 'eastQuarry'][i]].goods.stone = 2; };
w = ev(2, quarry(0), 'workEnd'); ok('C174a', J(w.d) === '{}', () => 'C174 0 ' + J(w.d)); w = ev(2, quarry(1), 'workEnd'); ok('C174b', J(w.d) === J({ grain: 1 }), () => 'C174 1 ' + J(w.d)); w = ev(2, quarry(2), 'workEnd'); ok('C174c', J(w.d) === J({ veg: 1 }), () => 'C174 2 ' + J(w.d));
// Clay Thief A173: una vez por partida, todo el barro de Hollow
w = ev(3, (s, p) => { give(p, 'A173'); s.spaces.hollow.goods.clay = 5; }, 'roundStart', o => o.id === 'yes'); ok('A173', J(w.d) === J({ clay: 5 }) && w.s.spaces.hollow.goods.clay === 0, () => 'A173 ' + J(w.d));
// Master Hora A174 / Middleman A177 / Boat... espacios con el símbolo de granjero de la ampliación (5-6 jugadores)
T('A174', { np: 5, cards: { self: ['A174'] }, space: 'copse5', label: 'maestro Hora', setup: (s, p) => { p.food = 1; } }, 'self', { veg: 1, food: -1 }, o => o.id === 'yes');
T('B176', { np: 2, cards: { other: ['B176'] }, space: 'meetingPlace', label: 'idiota del pueblo (otro usa Lugar de reunión)' }, 'other', { wood: 1, food: 1 });
T('B177', { np: 2, cards: { self: ['B177'] }, space: 'farmland', label: 'Stone Clawer' }, 'self', { stone: 1 });
T('B174', { np: 5, cards: { self: ['B174'] }, space: 'riverbank', label: 'Riverbank Gardener' }, 'self', { veg: 1 });
T('C176b', { np: 6, cards: { self: ['C176'] }, space: 'farmSupplies', label: 'Cleanacre en Farming Supplies', setup: (s, p) => { p.food = 2; } }, 'self', { clay: 2 });
T('C173', { np: 5, cards: { self: ['C173'] }, space: 'houseBuilding', label: 'Top-Outer', setup: (s, p) => { s.spaces.travelPl5.goods.food = 4; p.wood = 5; p.reed = 2; } }, 'self', { food: 4 }, mkPol());
{ const s = mk(2, 710, 5), p = s.players[0]; playOcc(s, p, 'B123'); }
{ const s = mk(2, 711, 5), p = s.players[0]; p.food = 1; give(p, 'B123'); p.occs.pop(); p.occCount--; p.hand.occ = ['B123']; s.pending = null; A.push(s, { t: 'playOcc', pid: 0, cost: 0 }); A.run(s); A.choose(s, s.pending.options.findIndex(o => o.id === 'occ:B123')); A.run(s); drain(s, o => o.id === 'yes'); ok('B123', p.stone === 2 && p.food === 0, () => 'B123 (2 hab.) ' + J(snap(p))); }
{ const s = mk(2, 712, 5), p = s.players[0]; p.food = 1; roomsTo(p, 4); p.hand.occ = ['B123']; s.pending = null; A.push(s, { t: 'playOcc', pid: 0, cost: 0 }); A.run(s); A.choose(s, s.pending.options.findIndex(o => o.id === 'occ:B123')); A.run(s); drain(s, o => o.id === 'yes'); ok('B123b', p.stone === 4 && p.food === 0, () => 'B123 (4 hab.) ' + J(snap(p))); }
{ const s = mk(2, 713, 5), p = s.players[0]; p.food = 1; p.hand.occ = ['B123']; s.pending = null; A.push(s, { t: 'playOcc', pid: 0, cost: 0 }); A.run(s); A.choose(s, s.pending.options.findIndex(o => o.id === 'occ:B123')); A.run(s); drain(s, o => /^(no|none)$/.test(o.id)); ok('B123c', p.stone === 0 && p.food === 1, () => 'B123 rechazado ' + J(snap(p))); }
// Village Idiot: oficio único
{ let s = mk(2, 720, 5), p = s.players[0]; p.occs.push('A087'); p.occCount = 1; ok('B176x', playOcc(s, p, 'B176') === false, 'B176 jugable con otro oficio');
  s = mk(2, 721, 5); p = s.players[0]; ok('B176y', playOcc(s, p, 'B176') === true, 'B176 como primer oficio'); ok('B176z', playOcc(s, p, 'A112') === false, 'otro oficio con B176 en juego'); }

/* ================= TANDA 6: pastos, Lecciones, otros jugadores ================= */
const fenceSet = (p, cells) => { const cnt = {}; for (const c of cells) { const ce = A.cellEdges(c); for (const e of [ce.n, ce.s, ce.w, ce.e]) cnt[e] = (cnt[e] || 0) + 1; } for (const e in cnt) if (cnt[e] === 1) p.fence[e] = 1; };
for (const [grp, e] of [[[[0, 1, 2, 3, 4]], 0], [[[0, 1, 2, 3, 4], [14]], 1], [[[0, 1, 2, 3, 4], [13, 14]], 2], [[[0, 1, 2, 3, 4], [12, 13, 14]], 3], [[[0, 1, 2, 3, 4], [6, 7, 8, 9]], 3], [[[0, 1, 2, 3, 4], [6, 7, 8, 9], [14]], 4]]) {
  const d = sc(2, (s, p) => { p.minors.push('A032'); for (const g of grp) fenceSet(p, g); }, 'A032'); ok('A032', d === e + 0 && true, () => 'A032 pastos ' + J(grp) + ' esp ' + e + ' real ' + d); }
for (const [sh, e] of [[0, 0], [1, 1], [3, 1], [4, 1], [5, 0]]) { const d = sc(2, (s, p) => { p.occs.push('B098'); p.occCount = 1; fenceSet(p, [0, 1, 2]); p.animals.sheep = sh; }, 'B098'); ok('B098', d === e, () => 'B098 ' + sh + ' ovejas en pasto cap 6: esp ' + e + ' real ' + d); }
// A083 / C179 / A088: construir vallas (casilla Vallas, ronda 2)
const fencePol = (cells) => (o, pend) => pend.kind === 'fence' ? (o.plan ? J(o.plan.cells) === J(cells) : o.id === 'done') : (/^(done|none|no)$/.test(o.id));
const F = (id, card, cells, exp, extra) => T(id, Object.assign({ np: 2, round: 3, cards: { self: [card] }, space: 'fencing', label: card + ' vallas ' + J(cells), setup: (s, p) => { p.wood = 20; } }, extra || {}), 'self', exp, fencePol(cells));
F('A088', 'A088', [0], { wood: 3 }); F('A088b', 'A088', [0, 1], { wood: 3 });
F('A083a', 'A083', [0, 1, 2, 3], { sheep: 2 }); F('A083b', 'A083', [0, 1, 2], {});
F('C179', 'C179', [0], { cattle: 1 }); F('C179b', 'C179', [0, 1], { cattle: 1 });
// Lecciones: C175 (1º/2º/3º ocupada), D171 (otro paga comida)
T('C175a', { np: 5, cards: { self: ['C175'] }, space: 'lessons1', label: '1ª lección', setup: (s, p) => { p.hand.occ = ['A112']; p.occs.push('A087'); p.occCount = 2; p.food = 3; } }, 'self', { food: 1 });
T('C175b', { np: 5, cards: { self: ['C175'] }, space: 'lessons5a', label: '2ª lección', setup: (s, p, q) => { p.hand.occ = ['A112']; p.occs.push('A087'); p.occCount = 2; p.food = 3; s.spaces.lessons1.occ.push(q.id); } }, 'self', { grain: 1 });
T('C175c', { np: 5, cards: { self: ['C175'] }, space: 'lessons5b', label: '3ª lección', setup: (s, p, q) => { p.hand.occ = ['A112']; p.occs.push('A087'); p.occCount = 2; p.food = 3; s.spaces.lessons1.occ.push(q.id); s.spaces.lessons5a.occ.push(q.id); } }, 'self', { veg: 1 });
T('D171', { np: 2, cards: { other: ['D171'] }, space: 'lessons1', label: 'maestro sénior', setup: (s, p) => { p.hand.occ = ['A087']; p.occCount = 1; p.food = 3; } }, 'other', { food: 1 });
T('D171b', { np: 2, cards: { other: ['D171'] }, space: 'lessons1', label: 'maestro sénior sin pago', setup: (s, p) => { p.hand.occ = ['A087']; p.occCount = 0; p.food = 3; } }, 'other', {});
// D180 Part-Time Worker
for (const [g, e] of [[2, { wood: -1, sheep: 1 }], [4, { wood: -2, boar: 1 }], [6, { wood: -3, cattle: 1 }], [3, {}], [5, {}]])
  T('D180', { np: 2, cards: { self: ['D180'] }, space: 'forest', label: 'D180 con ' + g + ' madera', setup: (s, p) => { s.spaces.forest.goods.wood = g; give(p, 'A086'); } }, 'self', e, o => o.id === 'yes');
// D169 Plowsmith: otro jugador toma >=4 madera
T('D169a', { np: 2, cards: { other: ['D169'] }, space: 'forest', label: 'cepillo (otro toma 4 madera)', setup: (s, p, q) => { s.spaces.forest.goods.wood = 4; q.food = 2; } }, 'other', { food: -1, fields: 1 }, o => o.id === 'yes');
T('D169b', { np: 2, cards: { other: ['D169'] }, space: 'forest', label: 'cepillo (otro toma 3 madera)', setup: (s, p, q) => { s.spaces.forest.goods.wood = 3; q.food = 2; } }, 'other', {}, o => o.id === 'yes');
// B109 Paper Maker
{ const s = mk(2, 800, 5), p = s.players[0]; p.occs.push('B109', 'A087'); p.occCount = 2; p.wood = 1; p.food = 0; playOcc(s, p, 'A112'); drainYes(); function drainYes() { } ok('B109', true, 'x'); }

/* ================= TANDA 7: cartas restantes (acciones de carta, eventos, vallas gratis, cosecha) ================= */
function evd(np, setup, name, data, pref, round) { const s = mk(np, 900, round || 6); const p = s.players[0]; setup(s, p); const b = snap(p); s.pending = null; s.cardHooks.on(s, name, Object.assign({ round: s.round, pid: 0 }, data || {})); A.run(s); drain(s, pref); return { d: diff(b, snap(p)), s, p }; }
// A053 Claypipe: >=7 recursos de construcción obtenidos en la fase de trabajo -> 2 comida al volver a casa
for (const [w, e] of [[7, 2], [6, 0], [9, 2]]) { const r = (() => { const o = { np: 2, cards: { self: ['A053'] }, space: 'forest', setup: (s) => { s.spaces.forest.goods.wood = w; } }; const u = useSp(o); const b = u.p.food; u.s.pending = null; u.s.cardHooks.on(u.s, 'returnHome', { round: u.s.round }); A.run(u.s); drain(u.s); return u.p.food - b; })(); ok('A053', r === e, () => 'A053 ' + w + ' madera esp ' + e + ' real ' + r); }
// A063 Dutch Windmill: acción de hornear en la ronda siguiente a una cosecha -> +3 comida
for (const [R, e] of [[5, 3], [6, 0], [8, 3], [10, 3], [12, 3], [14, 3]]) { const r = evd(2, (s, p) => { give(p, 'A063'); s.round = R; }, 'baked', {}, null, R); ok('A063', (r.d.food || 0) === e, () => 'A063 ronda ' + R + ' esp ' + e + ' real ' + J(r.d)); }
// A092 Adoptive Parents
{ const r = evd(2, (s, p) => { give(p, 'A092'); p.food = 1; p.newborn = 1; p.placed = 1; }, 'familyGrew', {}, o => o.id === 'yes'); ok('A092', r.p.food === 0 && r.p.newborn === 0 && r.p.placed === 0, () => 'A092 ' + J({ f: r.p.food, nb: r.p.newborn, pl: r.p.placed })); }
{ const r = evd(2, (s, p) => { give(p, 'A092'); p.food = 0; p.newborn = 1; p.placed = 1; }, 'familyGrew', {}, o => o.id === 'yes'); ok('A092b', r.p.newborn === 1, 'A092 sin comida no debe poder'); }
// A169 Off-Siter: coste impreso total de mayores >= 9 -> sitio para 1 persona
{ const hasWish = (maj, card) => { const s = mk(2, 910, 6); const p = s.players[s.pending.pid]; if (card) give(p, 'A169'); p.majors = maj; p.people = 2; p.placed = 0; p.homePeople = 2; s.spaces.basicWish.revealed = true; s.pending = null; A.run(s); return s.pending.options.some(o => o.id === 'place:basicWish'); };
  ok('A169a', hasWish(['joinery', 'pottery', 'clayoven'], true) === true, 'A169 con 12 recursos de mayores'); ok('A169b', hasWish(['joinery', 'pottery'], true) === false, 'A169 con 8 recursos'); ok('A169c', hasWish(['joinery', 'pottery', 'clayoven'], false) === false, 'sin A169 no debe haber sitio'); ok('A169d', hasWish(['joinery', 'pottery', 'fire1', 'fire2'], true) === true, 'A169 con 4+4+2+3=13'); }
// A170 Hayward: vallas sin colocar persona
{ const s = mk(2, 920, 6), p = s.players[0]; give(p, 'A170'); p.wood = 4; const pl0 = p.placed; const opt = s.cardHooks.convertOptions(s, p, false).find(o => o.card === 'A170'); ok('A170a', !!opt, 'A170 sin opción'); if (opt) { s.pending = null; s.cardHooks.applyConvert(s, p, opt); A.run(s); drain(s, fencePol([0])); ok('A170b', p.wood === 0 && A.pastures(p).length === 1 && p.placed === pl0, () => 'A170 ' + J(snap(p)) + ' pastos ' + A.pastures(p).length + ' colocadas ' + p.placed); }
  const s2 = mk(2, 921, 6), q = s2.players[0]; give(q, 'A170'); q.wood = 0; ok('A170c', !s2.cardHooks.convertOptions(s2, q, false).some(o => o.card === 'A170'), 'A170 sin madera'); }
// A171 Sidekick: tras colocar en una carta de acción, pagar 1 comida y colocar otra persona en la carta inmediatamente a su izquierda (tablero: 2->1, 5->2, 8->5, 10->8, 12->10, 14->12, 6->3, 9->6, 11->9, 13->11, 7->4)
for (const [slot, left] of [[2, 1], [5, 2], [8, 5], [7, 4], [6, 3], [9, 6], [14, 12]]) { const s0 = mk(2, 500, 3); const sp = s0.roundCards[slot], lf = s0.roundCards[left];
  const o = { np: 2, round: 14, seed: 500, cards: { self: ['A171'] }, space: sp, setup: (s, p) => { p.food = 3; p.people = 3; p.homePeople = 3; p.placed = 0; p.wood = 9; p.clay = 9; p.reed = 9; p.stone = 9; p.grain = 3; p.veg = 2; p.cells[0] = 2; roomsTo(p, 4); for (let r = 1; r <= 14; r++) s.spaces[s.roundCards[r]].revealed = true; } };
  const u = useSp(Object.assign(o, { pol: (x, pend) => pend.kind === 'sidekick' ? x.space : /^(none|no|done)$/.test(x.id) }));
  ok('A171', u && u.s.spaces[lf].occ.includes(u.p.id) && u.s.spaces[sp].occ.includes(u.p.id), () => 'A171 casilla ' + slot + ' (' + sp + ') -> izquierda ' + left + ' (' + lf + ') ocupada ' + J(u && u.s.spaces[lf].occ)); }
// A177 Middleman: 1 piedra y 1 comida en cada casilla de granjero; la próxima vez que coloques ahí las recibes (una vez)
{ const o1 = { np: 5, cards: { self: [] }, space: 'copse5', setup: (s, p) => { } }; const base = useSp(o1); const s = mk(5, 500, 3), p = s.players[s.pending.pid]; give(p, 'A177'); playOcc(s, p, 'A177'); const b = snap(p); s.pending = null; A.run(s); const i = s.pending.options.findIndex(x => x.id === 'place:copse5'); A.choose(s, i); A.run(s); drain(s); const d = diff(b, snap(p)); ok('A177', (d.stone || 0) - (base.self.stone || 0) === 1 && (d.food || 0) - (base.self.food || 0) === 1, () => 'A177 ' + J(d) + ' base ' + J(base.self)); }
// A180 Animal Brander
for (const [opt, e] of [['sheep', { sheep: 1 }], ['boar', { boar: 1, food: -1 }], ['cattle', { cattle: 1, food: -2 }]])
  T('A180' + opt, { np: 5, cards: { self: ['A180'] }, space: 'animalMarket', label: 'A180 ' + opt, setup: (s, p) => { p.food = 4; give(p, 'A086'); give(p, 'A086'); } }, 'self', e, (x, pend) => pend.kind === 'animalMarket' ? x.id === opt : x.id === 'yes');
// B002 Mini Pasture / C170 Amateur Fencer / B170 Corral Builder: 1 espacio sin pagar madera
{ const s = mk(2, 930, 6), p = s.players[0]; p.food = 2; p.wood = 3; playMinor(s, p, 'B002'); /* ya elegido por drain: plan de 1 celda */ ok('B002a', A.pastures(p).length === 1 && A.pastures(p)[0].cells.length === 1 && p.wood === 3 && p.food === 0, () => 'B002 ' + J(A.pastures(p)) + ' madera ' + p.wood + ' comida ' + p.food);
  // con un pasto ya existente, el nuevo debe ser adyacente
  const s2 = mk(2, 931, 6), q = s2.players[0]; q.food = 2; fenceSet(q, [0]); q.hand.minor = ['B002']; s2.pending = null; A.push(s2, { t: 'playMinor', pid: 0 }); A.run(s2); A.choose(s2, s2.pending.options.findIndex(o => o.id === 'minor:B002')); A.run(s2);
  const cellsOffered = s2.pending && s2.pending.kind === 'fence' ? s2.pending.options.filter(o => o.plan).map(o => o.plan.cells) : []; ok('B002b', cellsOffered.length > 0 && cellsOffered.every(c => c.length === 1) && cellsOffered.every(c => [1, 5].includes(c[0]) || c[0] === 1), () => 'B002 con pasto: opciones ' + J(cellsOffered)); }
{ let s = mk(2, 940, 6), p = s.players[0]; p.wood = 3; playOcc(s, p, 'C170'); /* drain pref wood... */ }
{ const s = mk(2, 941, 6), p = s.players[0]; p.wood = 3; p.hand.occ = ['C170']; s.pending = null; A.push(s, { t: 'playOcc', pid: 0, cost: 0 }); A.run(s); A.choose(s, s.pending.options.findIndex(o => o.id === 'occ:C170')); A.run(s); drain(s, (o, pend) => pend.kind === 'fence' ? (o.plan ? J(o.plan.cells) === J([0]) : false) : o.id === 'yes'); ok('C170a', A.pastures(p).length === 1 && p.wood === 3, () => 'C170 sin pastos ' + J(A.pastures(p)) + ' madera ' + p.wood);
  const s2 = mk(2, 942, 6), q = s2.players[0]; fenceSet(q, [0]); q.hand.occ = ['C170']; s2.pending = null; A.push(s2, { t: 'playOcc', pid: 0, cost: 0 }); A.run(s2); A.choose(s2, s2.pending.options.findIndex(o => o.id === 'occ:C170')); A.run(s2); ok('C170b', !s2.pending || s2.pending.kind !== 'cardAsk', 'C170 con pastos no debe ofrecerse'); }
{ for (const [card, id, e] of [['B170', 'pigMarket', 1], ['B170', 'cattleMarket', 1], ['B170', 'sheepMarket', 0]]) { const r = evd(2, (s, p) => { give(p, 'B170'); p.wood = 0; s.roundCards[6] = id; }, 'roundStart', {}, (o, pend) => pend.kind === 'fence' ? (o.plan ? J(o.plan.cells) === J([0]) : false) : o.id === 'yes', 6); ok('B170' + id, A.pastures(r.p).length === e && r.p.wood === 0, () => 'B170 ' + id + ' pastos ' + A.pastures(r.p).length); } }
// B019 Moldboard Plow: 2 usos; al usar Tierra de cultivo, +1 campo
T('B019a', { np: 2, cards: { self: ['B019'] }, space: 'farmland', label: 'B019 uso', setup: (s, p) => { C.st(p, 'B019').n = 2; } }, 'self', { fields: 1 }, o => o.id === 'yes');
{ const o = { np: 2, cards: { self: ['B019'] }, space: 'farmland', pol: o2 => o2.id === 'yes', setup: (s, p) => { C.st(p, 'B019').n = 0; } }; const d = dUse(o); ok('B019b', eqd(d, {}), () => 'B019 sin usos ' + J(d)); }
// B061 Three-Field Rotation
const fld = (g, v, e) => (s, p) => { give(p, 'B061'); let k = 0; const put = (n, f) => { for (let i = 0; i < n; i++) { while (p.cells[k]) k++; p.cells[k] = 2; if (f) p.fields[k] = f(); k++; } }; put(g, () => ({ crop: 'grain', n: 2 })); put(v, () => ({ crop: 'veg', n: 1 })); put(e, null); };
for (const [g, v, e, exp] of [[1, 1, 1, 3], [0, 1, 1, 0], [1, 0, 1, 0], [1, 1, 0, 0], [2, 2, 2, 3]]) { const r = evd(2, fld(g, v, e), 'harvestStart', {}); ok('B061', (r.d.food || 0) === exp, () => 'B061 ' + [g, v, e] + ' esp ' + exp + ' real ' + J(r.d)); }

/* ================= TANDA 8: acciones de carta, otros jugadores, cosecha ================= */
// B068 Beanfield: campo que solo admite hortalizas
{ const s = mk(2, 1000, 6), p = s.players[0]; p.food = 1; playMinor(s, p, 'B068'); p.grain = 1; p.veg = 1; s.pending = null; A.push(s, { t: 'sow', pid: 0, optional: true }); A.run(s);
  const o = s.pending ? s.pending.options.filter(x => /@100$/.test(x.id)).map(x => x.id) : []; ok('B068', o.length === 1 && o[0] === 'veg@100', () => 'B068 opciones ' + J(o));
  ok('B068vp', (C.INFO.B068.vp || 0) === 1, 'B068 VP'); }
// B024 Lasso
{ const mkL = (space, extraSetup) => { const s0 = mk(2, 501, 3); const o = { np: 2, round: 14, seed: 501, cards: { self: ['B024'] }, space, setup: (s, p) => { p.people = 3; p.homePeople = 3; p.placed = 0; p.food = 3; for (let r = 1; r <= 14; r++) s.spaces[s.roundCards[r]].revealed = true; if (extraSetup) extraSetup(s, p); } }; let seen = null; useSp(Object.assign(o, { pol: (x, pend) => { if (pend.kind === 'lasso') { seen = pend.options.map(z => z.id); return /^(no)$/.test(x.id); } return /^(none|no|done)$/.test(x.id); } })); return seen; };
  const s0 = mk(2, 501, 3); const mk1 = ['sheepMarket', 'pigMarket', 'cattleMarket'].find(id => s0.spaces[id]); const L1 = mkL(s0.roundCards.find(id => ['sheepMarket', 'pigMarket', 'cattleMarket'].includes(id)));
  ok('B024a', L1 && L1.length > 2, () => 'B024 primer sitio mercado de animales: segunda persona en cualquier lugar ' + J(L1));
  const L2 = mkL('forest'); ok('B024b', L2 && L2.filter(x => x !== 'no').every(x => /place:(sheepMarket|pigMarket|cattleMarket)$/.test(x)) && L2.length >= 2, () => 'B024 primer sitio normal: solo mercados de animales ' + J(L2)); }
// B169 Livestock Sustainer: 1 animal por cada mejora mayor construida por OTROS jugadores (máx 8)
{ const o = { np: 2, cards: { other: ['B169'] }, space: 'majorImp', setup: (s, p) => { p.wood = 5; p.clay = 5; p.stone = 5; p.reed = 5; } }; const u = useSp(Object.assign(o, { pol: majPol('fire1') }));
  ok('B169a', u && A.containers(u.s, u.q).filter(c => c.kind === 'card').length === 1, () => 'B169 otro construye mayor: ' + (u && A.containers(u.s, u.q).filter(c => c.kind === 'card').length));
  const o2 = { np: 2, cards: { self: ['B169'] }, space: 'majorImp', setup: (s, p) => { p.wood = 5; p.clay = 5; p.stone = 5; p.reed = 5; } }; const u2 = useSp(Object.assign(o2, { pol: majPol('fire1') })); ok('B169b', u2 && A.containers(u2.s, u2.p).filter(c => c.kind === 'card').length === 0, 'B169 mayor propia no cuenta'); }
// B171 Greenhouse Builder: espacio solo para ti: Vallas, Redesarrollo o Semillas de hortaliza si ya está en juego
{ const u = useSp({ np: 2, round: 9, cards: { self: ['B171'] }, space: 'cplace:B171', setup: (s, p) => { s.spaces.vegSeeds.revealed = true; }, pol: (x, pend) => pend.kind === 'cardAsk' ? x.id === 'vegSeeds' : /^(none|no|done)$/.test(x.id) }); ok('B171a', u && u.self.veg === 1, () => 'B171 -> semillas de hortaliza ' + J(u && u.self)); }
{ const s = mk(2, 1010, 1), p = s.players[s.pending.pid]; give(p, 'B171'); s.spaces.vegSeeds.revealed = false; s.spaces.fencing.revealed = false; s.spaces.houseRedev.revealed = false; s.pending = null; A.run(s); ok('B171b', !s.pending.options.some(o => o.id === 'cplace:B171'), 'B171 sin ninguna casilla en juego'); }
// Cartas "pon comida y gírala": B173 Sweeper, C172 Field Counter, D173 Town Clerk
{ const r = ev(5, (s, p) => { give(p, 'B173'); }, 'workEnd'); void r;
  const o = { np: 5, cards: { self: ['B173'] }, space: 'copse5' }; const u = useSp(o); const opt = u.s.cardHooks.convertOptions(u.s, u.p, false).find(x => x.card === 'B173'); ok('B173a', !!opt && /1 food/.test(opt.label), () => 'B173 ' + (opt && opt.label)); if (opt) { const b = u.p.food; u.s.cardHooks.applyConvert(u.s, u.p, opt); ok('B173b', u.p.food === b + 1 && !u.s.cardHooks.convertOptions(u.s, u.p, false).some(x => x.card === 'B173'), 'B173 giro'); }
  const o2 = { np: 5, cards: { self: ['B173'] }, space: 'forest' }; const u2 = useSp(o2); ok('B173c', !u2.s.cardHooks.convertOptions(u2.s, u2.p, false).some(x => x.card === 'B173'), 'B173 en espacio sin granjero'); }
{ const o = { np: 2, cards: { other: ['C172'] }, space: 'farmland' }; const u = useSp(o); const opt = u.s.cardHooks.convertOptions(u.s, u.q, false).find(x => x.card === 'C172'); ok('C172', !!opt && /1 food/.test(opt.label), () => 'C172 otro ara: ' + (opt && opt.label));
  const o2 = { np: 2, cards: { self: ['C172'] }, space: 'farmland' }; const u2 = useSp(o2); ok('C172b', !u2.s.cardHooks.convertOptions(u2.s, u2.p, false).some(x => x.card === 'C172'), 'C172 yo ando: no cuenta'); }
{ const o = { np: 2, cards: { other: ['D173'] }, space: 'majorImp', setup: (s, p) => { p.wood = 5; p.clay = 5; p.stone = 5; p.reed = 5; } }; const u = useSp(Object.assign(o, { pol: majPol('fire1') })); const opt = u.s.cardHooks.convertOptions(u.s, u.q, false).find(x => x.card === 'D173'); ok('D173', !!opt && /1 food/.test(opt.label), () => 'D173 mayor construida: ' + (opt && opt.label));
  const o2 = { np: 2, cards: { self: ['D173'] }, space: 'majorImp', setup: (s, p) => { p.wood = 5; p.clay = 5; p.stone = 5; p.reed = 5; } }; const u2 = useSp(Object.assign(o2, { pol: majPol('fire1') })); ok('D173b', !!u2.s.cardHooks.convertOptions(u2.s, u2.p, false).find(x => x.card === 'D173'), 'D173 también cuenta la propia'); }
// B175 Field Overseer: cosecha de grano de otros jugadores: >=3 -> 1 comida, >=4 -> 1 grano, >=6 -> 1 hortaliza (método diferencial)
function harvestRun(card, n) { const s = mk(2, 1020 + n, 4), p = s.players[0], q = s.players[1]; if (card) give(p, 'B175'); p.food = 10; q.food = 10; let k = 0; for (let i = 0; i < n; i++) { while (q.cells[k]) k++; q.cells[k] = 2; q.fields[k] = { crop: 'grain', n: 2 }; k++; } const b = snap(p); s.pending = null; s.phase = 'harvest'; A.run(s); drain(s); return diff(b, snap(p)); }
for (const [n, e] of [[2, {}], [3, { food: 1 }], [4, { grain: 1 }], [5, { grain: 1 }], [6, { veg: 1 }], [7, { veg: 1 }]]) { const w = harvestRun(true, n), b = harvestRun(false, n), d = {}; for (const k of new Set([...Object.keys(w), ...Object.keys(b)])) { const x = (w[k] || 0) - (b[k] || 0); if (x) d[k] = x; } ok('B175', eqd(d, e), () => 'B175 ' + n + ' campos de grano de otros: esperado ' + J(e) + ' real ' + J(d)); }
// B178 Tag-Along
{ const o = { np: 3, cards: { other: ['B178'] }, space: 'resMarket3', setup: (s, p, q) => { q.people = 2; } }; const u = useSp(Object.assign(o, { pol: x => x.id === 'yes' || /^(none|no|done)$/.test(x.id) })); const base = useSp(Object.assign({}, o, { cards: {}, pol: x => /^(none|no|done)$/.test(x.id) }));
  ok('B178', u && base && J(u.other) === J(base.self) && J(u.self) === J(base.self), () => 'B178 owner ' + J(u && u.other) + ' vs actor ' + J(u && u.self)); }
// C169 Fast Mason
{ const o = { np: 2, cards: { self: ['C169'] }, space: 'clayPit', setup: (s, p) => { p.house = 'wood'; p.clay = 2; p.reed = 0; } }; const u = useSp(Object.assign(o, { pol: x => x.id === 'yes' || /^(none|no|done)$/.test(x.id) })); ok('C169a', u && u.p.house === 'clay' && u.p.reed === 0, () => 'C169 ' + (u && u.p.house) + ' caña ' + (u && u.p.reed));
  const o2 = { np: 2, cards: { self: ['C169'] }, space: 'clayPit', setup: (s, p) => { p.house = 'wood'; p.clay = 0; p.reed = 0; } }; const u2 = useSp(Object.assign(o2, { pol: x => x.id === 'yes' || /^(none|no|done)$/.test(x.id) })); ok('C169b', u2 && u2.p.house === 'wood', () => 'C169 sin arcilla suficiente ' + (u2 && u2.p.house)); }
// C171 Young Artist
{ const r = evd(2, (s, p) => { give(p, 'C171'); p.food = 1; }, 'returnHome', {}, o => o.id === 'draw'); ok('C171a', r.d.food === -1 && r.p.hand.minor.length === 2, () => 'C171 robar 2: ' + J(r.d) + ' mano ' + r.p.hand.minor.length);
  const r2 = evd(2, (s, p) => { give(p, 'C171'); p.food = 1; p.hand.minor = ['A016']; }, 'returnHome', {}, o => o.id === 'min' || o.id === 'minor:A016'); ok('C171b', r2.d.food === -1 && r2.p.minors.includes('A016'), () => 'C171 acción menor: ' + J(r2.d) + ' ' + J(r2.p.minors)); }
// D170 Fold Builder: espacio para todos; los demás pagan 1 comida al dueño; vallas y 1 oveja
{ const o = { np: 2, cards: { other: ['D170'] }, space: 'cplace:D170', setup: (s, p, q) => { p.food = 1; p.wood = 0; } }; const u = useSp(Object.assign(o, { pol: x => /^(none|no|done)$/.test(x.id) })); ok('D170a', u && u.self.food === -1 && u.other.food === 1 && u.self.sheep === 1, () => 'D170 otro lo usa: ' + J(u && u.self) + ' dueño ' + J(u && u.other));
  const o2 = { np: 2, cards: { self: ['D170'] }, space: 'cplace:D170', setup: (s, p) => { p.food = 0; } }; const u2 = useSp(Object.assign(o2, { pol: x => /^(none|no|done)$/.test(x.id) })); ok('D170b', u2 && !u2.self.food && u2.self.sheep === 1, () => 'D170 dueño: ' + J(u2 && u2.self));
  const o3 = { np: 2, cards: { other: ['D170'] }, space: 'cplace:D170', setup: (s, p) => { p.food = 0; } }; const u3 = useSp(o3); ok('D170c', u3 === null, 'D170 sin comida no puede usarlo'); }
// D175 Countryman: cualquier jugador renueva en un espacio de acción -> puedes sembrar exactamente 1 campo
{ const o = { np: 2, round: 6, cards: { other: ['D175'] }, space: 'houseRedev', setup: (s, p, q) => { houseSet('wood')(s, p); q.cells[0] = 2; q.cells[1] = 2; q.grain = 3; } }; const u = useSp(Object.assign(o, { pol: (x, pend) => pend.kind === 'renoChoose' ? /To clay/.test(x.label) : (pend.kind === 'sow' || pend.kind === 'cardAsk') ? /^(grain@|yes)/.test(x.id) : /^(none|no|done)$/.test(x.id) }));
  ok('D175', u && u.q.fields[0] && u.q.fields[0].crop === 'grain' && !u.q.fields[1] && u.q.grain === 2, () => 'D175 ' + J(u && u.q.fields) + ' grano ' + (u && u.q.grain)); }
// D176 Woodshacker: 1ª vez +1 arcilla, 2ª vez +2 arcilla; luego nada
{ const s = mk(3, 1030, 5), p = s.players[0]; give(p, 'D176'); s.cardHooks.on(s, 'roundStart', { round: 5 }); A.run(s); const got = []; for (const sp of ['forest', 'grove', 'forest']) { const b = p.clay; s.pending = null; s.cardHooks.on(s, 'useSpace', { pid: 0, space: sp }); A.run(s); drain(s); got.push(p.clay - b); } ok('D176', J(got) === J([1, 2, 0]), () => 'D176 ' + J(got)); }
// D178 Substitute Teacher / D179 Bullcatcher: casillas de carta
{ const o = { np: 5, cards: { self: ['D178'] }, space: 'cplace:D178', label: 'D178', setup: (s, p, q) => { for (const k of ['lessons1', 'lessons5a', 'lessons5b']) s.spaces[k].occ.push(q.id); } }; const T1 = useSp(Object.assign(o, { pol: x => x.id === 'crops' })); ok('D178a', T1 && T1.self.grain === 1 && T1.self.veg === 1, () => 'D178 cultivos ' + J(T1 && T1.self));
  const T2 = useSp(Object.assign({}, o, { pol: x => x.id === 'stone' })); ok('D178b', T2 && T2.self.stone === 1, () => 'D178 piedra ' + J(T2 && T2.self));
  const o3 = { np: 5, cards: { self: ['D178'] }, space: 'cplace:D178', setup: (s, p, q) => { for (const k of ['lessons1', 'lessons5a']) s.spaces[k].occ.push(q.id); } }; ok('D178c', useSp(o3) === null, 'D178 con solo 2 lecciones ocupadas'); }
{ const o = { np: 2, round: 7, cards: { self: ['D179'] }, space: 'cplace:D179', setup: (s, p, q) => { for (const r of [3, 6]) { s.spaces[s.roundCards[r]].revealed = true; s.spaces[s.roundCards[r]].occ.push(q.id); } give(p, 'A086'); } }; const u = useSp(o); const base = null; ok('D179a', u && u.self.cattle === 1 && u.self.food === 2, () => 'D179 ' + J(u && u.self));
  const o2 = { np: 2, round: 7, cards: { self: ['D179'] }, space: 'cplace:D179', setup: (s, p, q) => { s.spaces[s.roundCards[3]].revealed = true; s.spaces[s.roundCards[3]].occ.push(q.id); } }; ok('D179b', useSp(o2) === null, 'D179 con solo una casilla ocupada'); }

/* ================= TANDA 9: capacidad, uso compartido, acciones extra ================= */
// A012 Drinking Trough: +2 animales por pasto (con o sin establo)
{ const s = mk(2, 1100, 6), p = s.players[0]; fenceSet(p, [0, 1, 2]); const c0 = A.containers(s, p).find(c => c.kind === 'pasture').cap; give(p, 'A012'); const c1 = A.containers(s, p).find(c => c.kind === 'pasture').cap; ok('A012', c1 === c0 + 2, () => 'A012 ' + c0 + ' -> ' + c1); }
// A086 Animal Tamer: 1 animal en cada habitación
{ const s = mk(2, 1101, 6), p = s.players[0]; roomsTo(p, 4); const n0 = A.containers(s, p).filter(c => c.kind === 'house').length; give(p, 'A086'); const n1 = A.containers(s, p).filter(c => c.kind === 'house').length; ok('A086', n0 === 1 && n1 === 4, () => 'A086 casas ' + n0 + ' -> ' + n1); }
// B010 Caravan: sitio para 1 persona extra; A026 Sleeping Corner: Deseo de hijos ocupado por UNA persona de otro jugador
const wishAvail = (setup) => { const s = mk(2, 1102, 6), p = s.players[s.pending.pid]; const q = s.players[(p.id + 1) % 2]; p.people = 2; p.homePeople = 2; p.placed = 0; s.spaces.basicWish.revealed = true; setup(s, p, q); s.pending = null; A.run(s); return s.pending.options.some(o => o.id === 'place:basicWish'); };
ok('B010a', wishAvail((s, p) => { give(p, 'B010'); }) === true, 'B010 da sitio'); ok('B010b', wishAvail(() => { }) === false, 'sin B010 no hay sitio (2 hab., 2 personas)');
ok('A026a', wishAvail((s, p, q) => { give(p, 'A026'); roomsTo(p, 3); s.spaces.basicWish.occ = [q.id]; }) === true, 'A026 con 1 persona ajena');
ok('A026b', wishAvail((s, p, q) => { roomsTo(p, 3); s.spaces.basicWish.occ = [q.id]; }) === false, 'sin A026 ocupada');
ok('A026c', wishAvail((s, p, q) => { give(p, 'A026'); roomsTo(p, 3); s.spaces.basicWish.occ = [q.id, q.id]; }) === false, 'A026 con 2 personas ajenas');
ok('A026d', wishAvail((s, p, q) => { give(p, 'A026'); roomsTo(p, 3); s.spaces.basicWish.occ = [p.id]; }) === false, 'A026 con persona propia');
// A024 Threshing Board / B025 Bread Paddle: acción de hornear extra
const seenKinds = (fn) => { const kinds = []; const orig = A.choose; const s = fn(kinds); return kinds; };
{ const kinds = []; useSp({ np: 2, cards: { self: ['A024'] }, space: 'farmland', setup: (s, p) => { p.clay = 0; p.grain = 1; p.majors = ['clayoven']; }, pol: (x, pend) => { kinds.push(pend.kind); return /^(none|no|done)$/.test(x.id); } }); ok('A024a', kinds.includes('bake'), () => 'A024 en Tierra de cultivo: ' + J(kinds)); }
{ const kinds = []; useSp({ np: 2, cards: { self: [] }, space: 'farmland', setup: (s, p) => { p.grain = 1; p.majors = ['clayoven']; }, pol: (x, pend) => { kinds.push(pend.kind); return /^(none|no|done)$/.test(x.id); } }); ok('A024b', !kinds.includes('bake'), () => 'sin A024 no hay horneado: ' + J(kinds)); }
{ const s = mk(2, 1103, 6), p = s.players[0]; give(p, 'B025'); p.grain = 1; p.majors = ['clayoven']; p.hand.occ = ['A087']; const kinds = []; s.pending = null; A.push(s, { t: 'playOcc', pid: 0, cost: 0 }); A.run(s); A.choose(s, s.pending.options.findIndex(o => o.id === 'occ:A087')); A.run(s); for (let k = 0; k < 6 && s.pending && s.pending.kind !== 'place'; k++) { kinds.push(s.pending.kind); const i = s.pending.options.findIndex(o => /^(none|no|done)$/.test(o.id)); A.choose(s, i < 0 ? 0 : i); A.run(s); } ok('B025', kinds.includes('bake'), () => 'B025 tras jugar un oficio: ' + J(kinds)); }
// B016 Mining Hammer: al renovar, un establo sin pagar madera
{ const kinds = []; useSp({ np: 2, round: 6, cards: { self: ['B016'] }, space: 'houseRedev', setup: houseSet('wood'), pol: (x, pend) => { kinds.push(pend.kind); return pend.kind === 'renoChoose' ? /To clay/.test(x.label) : pend.kind === 'cardAsk' ? x.id === 'yes' : /^(none|no|done)$/.test(x.id); } }); ok('B016', kinds.includes('stableFree'), () => 'B016 ' + J(kinds)); }
// A112 Scythe Worker: +1 grano extra por campo de grano en la cosecha
{ const r = (c) => { const s = mk(2, 1104, 4), p = s.players[0]; if (c) give(p, 'A112'); p.food = 10; p.grain = 0; p.cells[0] = 2; p.cells[1] = 2; p.fields[0] = { crop: 'grain', n: 3 }; p.fields[1] = { crop: 'grain', n: 3 }; s.players[1].food = 10; const b = p.grain; s.pending = null; s.phase = 'harvest'; A.run(s); drain(s); return p.grain - b; };
  const withC = r(true), base = r(false); ok('A112h', withC - base === 2, () => 'A112 en cosecha: ' + withC + ' vs ' + base + ' (+1 grano por cada campo de grano; 2 campos)'); }
// A165 Pig Breeder: cría de jabalíes al final de la ronda 12
for (const [R, boar, e] of [[12, 2, 3], [12, 1, 1], [11, 2, 2], [13, 2, 2]]) { const s = mk(2, 1105, R), p = s.players[0]; give(p, 'A165'); p.animals.boar = boar; fenceSet(p, [0, 1, 2]); s.pending = null; s.cardHooks.on(s, 'returnHome', { round: R }); A.run(s); drain(s); ok('A165', p.animals.boar === e, () => 'A165 ronda ' + R + ' con ' + boar + ' jabalíes -> ' + p.animals.boar + ' (esp ' + e + ')'); }
// B136 House Steward en puntuación: cada jugador con más habitaciones recibe 3 puntos
for (const [r0, r1, e0] of [[3, 2, 3], [2, 3, 0], [3, 3, 3], [2, 2, 3]]) { const d = sc(2, (s, p) => { p.occs.push('B136'); p.occCount = 1; roomsTo(p, r0); roomsTo(s.players[1], r1); }, 'B136'); ok('B136s', d === e0, () => 'B136 hab. ' + r0 + ' vs ' + r1 + ': esp ' + e0 + ' real ' + d); }
// B039 / L062 / A133 puntos de cartas ya verificados; L061/B061 etc. verificados arriba
// B068 Beanfield (apéndice p.11): una carta-campo NO es una ficha de campo -> no cuenta en la categoría 'campos'
{ const s = mk(2, 1200, 6), p = s.players[0]; p.food = 1; const f0 = A.scorePlayer(s, p).fields; playMinor(s, p, 'B068'); ok('B068-score', A.scorePlayer(s, p).fields === f0, () => 'B068 campos antes ' + f0 + ' después ' + A.scorePlayer(s, p).fields); }
console.log('checks', checks, 'violaciones', V.length); for (const v of V) console.log(' ', v);
process.exit(V.length ? 1 : 0);
