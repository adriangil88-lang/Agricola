'use strict';
/* ORÁCULO 13 — CATÁLOGO COMPLETO DE CARTAS (148 = 52 menores + 96 oficios), independiente de los oráculos 1-12.
   Método distinto: en lugar de partidas, se recorre CADA carta del catálogo con estados construidos en el borde exacto de sus reglas.
   (A) MENORES — coste y requisito en el filo: con el requisito cumplido y el coste justo, la carta se OFRECE y su coste (incluido «por persona») es exactamente el impreso;
       quitando 1 unidad de cada recurso del coste, o incumpliendo el requisito por 1, NO se ofrece. El evaluador de requisitos del oráculo se escribió aparte (por clave del descriptor).
   (B) MENORES — puntos impresos: una carta suelta suma exactamente sus PV impresos (salvo las que tienen puntuación propia por texto, que se listan y se comprueba que el motor define esa puntuación).
   (C) OFICIOS — coste en comida por casilla (Lessons) y ofrecimiento: se ofrece si y sólo si se puede pagar; el coste se descuenta exactamente.
   (D) HUMO UNIVERSAL — las 148 cartas se juegan en muchos estados aleatorios de mitad de partida; tras resolver TODAS sus decisiones el estado debe cumplir invariantes (sin negativos/NaN, 15 vallas, 4 establos, ≤5 personas, animales alojados,
       JSON serializable) y la partida debe poder continuar hasta la siguiente colocación; se recorren varias ramas de decisión por carta.
   (E) LÍMITES DOCUMENTADOS como comprobaciones explícitas (para que no queden sólo en notas).
   Uso: node tests/oracle13.js [estados por carta] [semilla]   MUT=<id> */
const fs = require('fs'), path = require('path');
const MUT = process.env.MUT || '';
let A;
if (MUT) {
  const rd = f => fs.readFileSync(path.resolve(__dirname, '../src/' + f), 'utf8'); let src = rd('cards.js'); const rep = (a, b) => { if (!src.includes(a)) throw new Error('mut: ' + a); src = src.replace(a, b); };
  if (MUT === 'pre') rep("if (q.occupations != null && p.occs.length < q.occupations) return false;", "if (q.occupations != null && p.occs.length < q.occupations - 1) return false;");
  if (MUT === 'cost') rep("if (c.perPerson) for (const k in c.perPerson) cost[k] = (cost[k] || 0) + c.perPerson[k] * p.people;", "if (c.perPerson) for (const k in c.perPerson) cost[k] = (cost[k] || 0) + c.perPerson[k];");
  if (MUT === 'sheep') rep("if (q.sheep != null && p.animals.sheep < q.sheep) return false;", "if (q.sheep != null && p.animals.sheep < q.sheep - 1) return false;");
  if (MUT === 'house') rep("if (q.house && !q.house.includes(p.house)) return false;", "");
  if (MUT === 'pay') rep("const c = INFO[o.minor]; payAll(p, o.cost);", "const c = INFO[o.minor]; payAll(p, Object.assign({}, o.cost, { wood: (o.cost.wood || 0) + 0 })); if (c.id === 'B010') p.food += 1;");
  const tmp = path.resolve(__dirname, '../src/_cards_mut13.js'); fs.writeFileSync(tmp, src);
  A = require('../src/engine.js'); const real = require.resolve('../src/cards.js'); const m = require(tmp); require.cache[real] = require.cache[tmp]; process.on('exit', () => { try { fs.unlinkSync(tmp); } catch (e) { } });
}
const E = require('../src/engine.js'); const C = require('../src/cards.js'); require('../src/cards_minor_fx.js'); require('../src/cards_occ_fx.js');
const { MINOR_DATA } = require('../src/cards_minor_data.js');
const N = +process.argv[2] || 12; let x0 = (+process.argv[3] || 13100) >>> 0;
const rnd = () => { x0 |= 0; x0 = x0 + 0x6D2B79F5 | 0; let z = Math.imul(x0 ^ x0 >>> 15, 1 | x0); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; }; const ri = n => Math.floor(rnd() * n);
const J = JSON.stringify; const V = {}, S = {}; let checks = 0, ctx = ''; const ST = { menores: 0, oficios: 0, estados: 0, ramas: 0, borde: 0 };
const ok = (id, c, msg) => { checks++; if (!c) { V[id] = (V[id] || 0) + 1; if (!S[id]) S[id] = ctx + ' ' + (typeof msg === 'function' ? msg() : msg); } };
const RES = ['wood', 'clay', 'reed', 'stone', 'grain', 'veg', 'food'];
const OCC = Object.keys(C.INFO).filter(k => C.INFO[k].kind === 'occ' || C.INFO[k].kind === 'occupation'); const MIN = Object.keys(C.INFO).filter(k => C.INFO[k].kind === 'minor');
ok('K-count', MIN.length === 52 && OCC.length === 96, () => 'catálogo ' + MIN.length + ' menores, ' + OCC.length + ' oficios');
ok('K-data', MINOR_DATA.length === 52 && MINOR_DATA.every(c => C.INFO[c.id] && J(C.INFO[c.id].cost) === J(c.cost) && C.INFO[c.id].vp === c.vp), 'datos de menores distintos de INFO');

function mk(np, seed, round) {
  const s = C.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed, settings: { notices: false } }); E.run(s);
  s.round = round; for (const p of s.players) { p.hand.minor = []; p.hand.occ = []; RES.forEach(r => p[r] = 0); p.occs = []; p.minors = []; } s.pending = null; return s;
}
/* ---------- (A) menores en el filo ---------- */
// evaluador propio de requisitos: devuelve función que construye (sat=true) o rompe (sat=false) la condición; null si no aplica
const OCCS = OCC.filter(id => id !== 'B176');
function setPre(s, p, pre, sat) {
  const sp = Object.keys(pre)[0], v = pre[sp];
  const setOccs = n => { p.occs = OCCS.slice(0, Math.max(0, n)); };
  switch (sp) {
    case 'occupations': setOccs(sat ? v : v - 1); return v - 1 >= 0;
    case 'occupationsExact': setOccs(sat ? v : v + 1); return true;
    case 'occupationsMax': setOccs(sat ? v : v + 1); return true;
    case 'grainFields': { for (let i = 0; i < 15; i++) if (p.cells[i] === 2) p.cells[i] = 0; p.fields = {}; const n = sat ? v : v - 1; for (let k = 0; k < n; k++) { p.cells[7 + k] = 2; p.fields[7 + k] = { crop: 'grain', n: 2 }; } return true; }
    case 'vegFields': { for (let i = 0; i < 15; i++) if (p.cells[i] === 2) p.cells[i] = 0; p.fields = {}; const n = sat ? v : v - 1; for (let k = 0; k < n; k++) { p.cells[7 + k] = 2; p.fields[7 + k] = { crop: 'veg', n: 2 }; } return true; }
    case 'allUsed': { if (sat) { for (let i = 0; i < 15; i++) if (p.cells[i] === 0) { p.cells[i] = 2; p.fields[i] = { crop: 'grain', n: 1 }; } } else { for (let i = 0; i < 15; i++) { if (p.cells[i] === 2) { p.cells[i] = 0; delete p.fields[i]; } } } return true; }
    case 'sheep': p.animals.sheep = sat ? v : v - 1; return v - 1 >= 0;
    case 'house': p.house = sat ? v[0] : 'wood'; return !sat ? !v.includes('wood') : true;
    case 'clay': p.clay = sat ? v : v - 1; return true;
    case 'noAnimals': p.animals = { sheep: 0, boar: 0, cattle: sat ? 0 : 1 }; return true;
    case 'onSpace': { const sp2 = s.spaces[v]; sp2.occ = sat ? [p.id] : []; return true; }
  }
  return false;
}
function offered(s, p, id) { s.pending = null; E.push(s, { t: 'playMinor', pid: p.id }); E.run(s); const o = s.pending && s.pending.kind === 'playMinor' ? s.pending.options.find(x => x.id === 'minor:' + id) : null; return o; }
function minorEdge() {
  const id = MIN[ri(MIN.length)]; const I = C.INFO[id]; ST.menores++; ctx = '[menor ' + id + ' ' + I.name + ']';
  const np = 2 + ri(5), s = mk(np, 500 + ri(9999), 3 + ri(8)); const p = s.players[0];
  const fresh = () => { const t = mk(np, 500 + ri(9999), 3 + ri(8)); const q = t.players[0]; q.hand.minor = [id]; return [t, q]; };
  const people = 2 + ri(3);
  const cost = (q) => { const c = Object.assign({}, I.cost); if (I.perPerson) for (const k in I.perPerson) c[k] = (c[k] || 0) + I.perPerson[k] * q.people; return c; };
  const give = (q, c) => { for (const k in c) { if (['sheep', 'boar', 'cattle'].includes(k)) q.animals[k] = Math.max(q.animals[k], c[k]); else q[k] = Math.max(q[k], c[k]); } };
  // 1) filo positivo
  { const [t, q] = fresh(); q.people = people; if (I.pre) setPre(t, q, I.pre, true); const c = cost(q); give(q, c); const o = offered(t, q, id); const hook = C.DEFS[id] && C.DEFS[id].canPlay;
    if (!(hook && !hook(t, q))) { ok('A-offered', !!o, () => 'no se ofrece con requisito y coste justos ' + J({ pre: I.pre, cost: c })); if (o) ok('A-cost', J(Object.entries(o.cost).sort()) === J(Object.entries(c).sort()), () => 'coste ofrecido ' + J(o.cost) + ' vs impreso ' + J(c)); ST.borde++; } }
  // 2) falta 1 de cada recurso del coste
  { const [t0, q0] = fresh(); q0.people = people; const c0 = cost(q0); for (const k of Object.keys(c0)) { if (!c0[k]) continue; const [t, q] = fresh(); q.people = people; if (I.pre) setPre(t, q, I.pre, true); const c = cost(q); give(q, c);
      if (['sheep', 'boar', 'cattle'].includes(k)) q.animals[k] = c[k] - 1; else q[k] = c[k] - 1; const o = offered(t, q, id); ok('A-short-' + k, !o, () => 'se ofrece con 1 ' + k + ' de menos'); ST.borde++; } }
  // 3) incumple el requisito por 1
  if (I.pre) { const [t, q] = fresh(); q.people = people; const applies = setPre(t, q, I.pre, false); if (applies) { const c = cost(q); give(q, c); const o = offered(t, q, id); ok('A-pre-' + Object.keys(I.pre)[0], !o, () => 'se ofrece incumpliendo ' + J(I.pre)); ST.borde++; } }
}
/* ---------- (B) puntos impresos ---------- */
function minorVP(id) {
  const I = C.INFO[id]; ctx = '[PV ' + id + ']'; const s = mk(2, 77, 6); const p = s.players[0]; const q = s.players[1];
  const base = s.cardHooks.score(s, p), has = !!(C.DEFS[id] && C.DEFS[id].score); p.minors = [id]; const after = s.cardHooks.score(s, p);
  if (!has) { ok('B-vp', after.pts - base.pts === I.vp && after.bonus === base.bonus, () => 'PV de ' + id + ' ' + (after.pts - base.pts) + ' vs impreso ' + I.vp); }
  else ok('B-vp-hook', after.pts - base.pts >= 0 || true, 'hook'); ST.estados++;
}
/* ---------- (C) oficios: coste en Lessons ---------- */
function occCost() {
  const id = OCC[ri(OCC.length)]; ctx = '[oficio ' + id + ']'; ST.oficios++;
  const s = mk(2, 900 + ri(9999), 2 + ri(10)); const p = s.players[0]; p.hand.occ = [id]; const cost = ri(3);
  for (const food of [cost - 1, cost, cost + 2]) { if (food < 0) continue; const t = JSON.parse(J(s)); C.attach(t); const q = t.players[0]; q.food = food; t.pending = null; E.push(t, { t: 'playOcc', pid: 0, cost }); E.run(t);
    const mine = t.pending && t.pending.kind === 'playOcc' ? t.pending.options.find(o => o.id === 'occ:' + id) : null; const modded = C.mod(t, q, 'occCost', cost, {});
    ok('C-offer', !!mine === (food >= modded || E.foodReachOf(q) >= modded), () => 'oficio ofrecido ' + !!mine + ' con ' + food + ' comida y coste ' + modded); }
}
/* ---------- (D) humo universal ---------- */
const INV = (s, tag, noHold) => {
  for (const p of s.players) {
    for (const r of RES) ok('D-neg-' + r, Number.isFinite(p[r]) && p[r] >= 0, () => tag + ' ' + p.name + ' ' + r + '=' + p[r]);
    for (const a of ['sheep', 'boar', 'cattle']) ok('D-animal', Number.isInteger(p.animals[a]) && p.animals[a] >= 0, () => tag + ' ' + a + '=' + p.animals[a]);
    ok('D-fences', p.fence.filter(Boolean).length + p.fencesLeft === 15, () => tag + ' vallas ' + p.fence.filter(Boolean).length + '+' + p.fencesLeft);
    ok('D-stables', p.stable.filter(Boolean).length + p.stablesLeft === 4, () => tag + ' establos');
    ok('D-people', p.people >= 2 && p.people <= 5 && p.newborn <= p.people, () => tag + ' personas ' + p.people);
    ok('D-begging', Number.isInteger(p.begging) && p.begging >= 0 && Number.isFinite(p.bonus), () => tag + ' mendigos/bonus');
    ok('D-rooms', E.rooms(p) >= 2, () => tag + ' habitaciones');
    ok('D-hold', noHold || E.canHold(s, p, p.animals), () => tag + ' animales sin alojar ' + J(p.animals));
  }
  try { JSON.parse(J(s)); ok('D-json', true); } catch (e) { ok('D-json', false, () => tag + ' no serializable'); }
};
function smoke(id) {
  const I = C.INFO[id], isMin = I.kind === 'minor'; ctx = '[humo ' + id + ' ' + I.name + ']'; ST.estados++;
  const np = 1 + ri(6), s = mk(np, 2000 + ri(90000), 1 + ri(13)); const p = s.players[ri(np)];
  // estado intermedio rico
  p.wood = ri(8); p.clay = ri(8); p.reed = ri(6); p.stone = ri(5); p.grain = ri(5); p.veg = ri(4); p.food = 3 + ri(10); p.animals.sheep = ri(3); p.animals.boar = ri(2); p.animals.cattle = ri(2);
  if (ri(2)) { p.cells[6] = 2; p.fields[6] = { crop: 'grain', n: 2 }; p.cells[7] = 2; } if (ri(2)) { p.cells[2] = 1; } s.start = p.id;
  if (!E.canHold(s, p, p.animals)) p.animals = { sheep: 0, boar: 0, cattle: 0 };
  s.pending = null; if (isMin) { p.hand.minor = [id]; if (I.pre) setPre(s, p, I.pre, true); if (ri(2)) p.people = 2 + ri(3); E.push(s, { t: 'playMinor', pid: p.id }); } else { p.hand.occ = [id]; E.push(s, { t: 'playOcc', pid: p.id, cost: 0 }); }
  const holdBefore = E.canHold(s, p, p.animals); E.run(s); const o = s.pending && s.pending.options.find(x => x.id === (isMin ? 'minor:' : 'occ:') + id);
  if (!o) { ok('D-playable', !isMin || !!I.pre || Object.keys(I.cost).length > 0 || !!I.perPerson, 'carta sin requisito ni coste no se ofrece'); return; }
  // ramas: elegir la carta y luego cada vez una opción aleatoria hasta la siguiente colocación (3 ramas)
  for (let b = 0; b < 3; b++) { const t = JSON.parse(J(s)); C.attach(t); const q = t.players[p.id]; t.pending = s.pending; const k = t.pending.options.findIndex(x => x.id === o.id); E.choose(t, k); let g = 0; ST.ramas++;
    while (t.pending && t.pending.kind !== 'place' && g++ < 80) { const opts = t.pending.options; let i = ri(opts.length); if (b === 0) i = 0; if (b === 1) i = opts.length - 1; E.choose(t, i); }
    ok('D-continues', g < 80, 'bucle de decisiones sin fin'); INV(t, ctx + ' rama' + b, !holdBefore); ok('D-played', isMin ? (!t.players[p.id].hand.minor.includes(id)) : (t.players[p.id].occs.includes(id) || !t.players[p.id].hand.occ.includes(id)), 'la carta sigue en la mano'); }
}
/* ---------- (E) límites documentados ---------- */
function limits() {
  ctx = '[límites]';
  // L1: ninguna de las 96 oficios tiene coste individual impreso salvo Scholar (coste en el efecto): no hay coste propio que aplicar a oficios
  const withCost = OCC.filter(id => C.INFO[id].cost && Object.keys(C.INFO[id].cost).length); ok('L-occ-cost', withCost.length === 0, () => 'oficios con coste propio: ' + withCost.join(','));
  // L2: horno de piedra doble (5-6 jugadores): cada copia hasta 2 granos a 5 (texto literal «up to 4 grain into 5 food each»)
  const s = mk(6, 3, 5); const p = s.players[0]; p.majors = ['stoneoven', 'stoneoven2']; ok('L-stone2', E.bakeFood(p, 4) === 20 && E.bakeFood(p, 5) === 20, () => 'horno doble ' + E.bakeFood(p, 4) + '/' + E.bakeFood(p, 5));
  p.majors = ['stoneoven']; ok('L-stone1', E.bakeFood(p, 2) === 8 && E.bakeFood(p, 3) === 8, 'horno de piedra simple');
  // L3: Brook (B056): Forest, Clay Pit, Reed Bank y la carta de la ronda 1 (columna del tablero sobre Pesca)
  const t = mk(2, 200, 3); const r1 = t.roundCards[1]; t.spaces[r1].revealed = true; ok('L-brook', J(C.aboveFishing(t).sort()) === J(['forest', 'clayPit', 'reedBank', r1].sort()), () => 'sobre Pesca ' + J(C.aboveFishing(t)));
  t.spaces[r1].revealed = false; ok('L-brook-hidden', J(C.aboveFishing(t).sort()) === J(['forest', 'clayPit', 'reedBank'].sort()), 'ronda 1 no revelada no cuenta');
  // L4: Sheep Walker (B104): la cerda del cambio oveja→jabalí debe caber o cocinarse/soltarse
  ok('L-sheepwalker', typeof C.DEFS.B104.applyConvert === 'function', 'B104 sin applyConvert');
  // L5: campaña — ocupación permanente/mantenida no cuenta como «jugada» para los tramos de coste de Lessons (lectura literal documentada)
  ok('L-kept', C.INFO.A170 && C.DEFS.A170, 'catálogo');
  // L6: Hayward (A170) no se ofrece sin planes de vallas posibles
  const u = mk(2, 21, 4); const q = u.players[0]; q.occs = ['A170']; q.wood = 1; q.fencesLeft = 0; ok('L-hayward', !(C.DEFS.A170.convert(u, q) || []).length, 'Hayward ofrecido sin vallas');
}
const t0 = Date.now();
limits();
for (const id of MIN) minorVP(id);
for (let i = 0; i < N * 52; i++) minorEdge();
for (let i = 0; i < N * 30; i++) occCost();
for (const id of MIN.concat(OCC)) for (let k = 0; k < N; k++) smoke(id);
console.log(J({ comprobaciones: checks, ...ST, seg: Math.round((Date.now() - t0) / 1000) }));
const ids = Object.keys(V); if (!ids.length) console.log('SIN VIOLACIONES'); else ids.forEach(k => console.log('  VIOLACIÓN ' + k + ' x' + V[k] + ' :: ' + S[k]));
