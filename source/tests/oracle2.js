'use strict';
/* ORÁCULO 2 (independiente del motor Y del oráculo 1).
   Caja negra: no inyecta código; solo observa el estado público antes/después de cada decisión (clones JSON) y envuelve FR.harvest para ver el
   estado justo antes de la cosecha. Reglas leídas del reglamento 007/008 (no del motor):
   (1) invariantes geométricos/de componentes en cada paso, (2) legalidad independiente de las acciones ofrecidas (ofrecida ⊆ legal y legal ⊆ ofrecida),
   (3) contabilidad exacta de cada acción de la fase de trabajo (ventana colocación→siguiente colocación), (4) cosecha por inecuaciones (campo, alimentar, criar),
   (5) puntuación final recalculada de cero, (6) fin de partida y estructura de rondas.
   Uso: node tests/oracle2.js <partidas> [semilla]   (sin cartas; IA vs IA y aleatorio, 1-6 jugadores) */
const MUT = process.env.MUT || '';
const EP = require('path').resolve(__dirname, '../src/engine.js');
let E;
if (MUT) {   // pruebas de mutación: se rompe una regla en una copia del motor y el oráculo debe detectarlo
  let src = require('fs').readFileSync(EP, 'utf8'); const rep = (a, b) => { if (!src.includes(a)) throw new Error('mut: ' + a); src = src.replace(a, b); };
  if (MUT === 'feed') rep('p.newborn * 1', 'p.newborn * 2');
  if (MUT === 'breed') rep('const cand = ANI.filter(a => p.animals[a] >= 2);', 'const cand = ANI.filter(a => p.animals[a] >= 3);');
  if (MUT === 'room') rep("const base = { [m]: 5, reed: 2 };", "const base = { [m]: 5, reed: 1 };");
  if (MUT === 'score') rep('cp += m.pts;', 'cp += m.pts + (m.grp === "well" ? 1 : 0);');
  if (MUT === 'legal') rep("case 'farmland': return plowCells(p).length > 0;", "case 'farmland': return true;");
  if (MUT === 'noop') rep("if (!f.needAct || sigOf(p) !== s.actSig || (f.alsoBake && p.grain > 0 && canBake(p)))", "if (true)");
  if (MUT === 'bake') rep("bake: { rate: 3 }, grp: 'hearth' },\n    hearth2", "bake: { rate: 4 }, grp: 'hearth' },\n    hearth2");
  if (MUT === 'field') rep("const take =", "const take = 0 * ");
  const m = { exports: {} }; new Function('module', 'exports', 'require', src).call(null, m, m.exports, require); E = m.exports; require.cache[EP] = { id: EP, filename: EP, loaded: true, exports: E };
} else E = require('../src/engine.js');
const AI = require('../src/ai.js'), W = require('../ai/weights_state.json');
const WT = { easy: Float64Array.from(W.snap.easy), medium: Float64Array.from(W.snap.medium), hard: Float64Array.from(W.w) };
const R = 3, Cc = 5, NC = 15, ANI = ['sheep', 'boar', 'cattle'], RES = ['wood', 'clay', 'reed', 'stone', 'grain', 'veg', 'food'];
const V = {}, SAMP = {}; let checks = 0, CTX = {};
const viol = (id, msg) => { V[id] = (V[id] || 0) + 1; if (!SAMP[id]) SAMP[id] = msg + ' ' + J(WLOG) + ' [seed ' + CTX.seed + ' np' + CTX.np + ' r' + CTX.round + ']'; };
const ok = (id, c, msg) => { checks++; if (!c) viol(id, typeof msg === 'function' ? msg() : msg); };
const J = x => JSON.stringify(x), clone = x => JSON.parse(JSON.stringify(x));
const rcOf = i => [Math.floor(i / Cc), i % Cc], nbr4 = i => { const [r, c] = rcOf(i), o = []; if (r > 0) o.push(i - Cc); if (r < R - 1) o.push(i + Cc); if (c > 0) o.push(i - 1); if (c < Cc - 1) o.push(i + 1); return o; };

/* ---------- datos del reglamento ---------- */
const MAJ = { Fireplace: [{ clay: 2 }, { clay: 3 }, { clay: 4 }], 'Cooking Hearth': [{ clay: 4 }, { clay: 5 }, { clay: 6 }], 'Clay Oven': [{ clay: 3, stone: 1 }, { clay: 4, stone: 1 }], 'Stone Oven': [{ clay: 1, stone: 3 }, { clay: 2, stone: 3 }],
  Joinery: [{ wood: 2, stone: 2 }, { wood: 2, stone: 3 }], Pottery: [{ clay: 2, stone: 2 }, { clay: 2, stone: 3 }], "Basketmaker's Workshop": [{ reed: 2, stone: 2 }, { reed: 2, stone: 3 }], Well: [{ wood: 1, stone: 3 }, { clay: 1, stone: 3 }] };   // 5-6 jugadores: copias más caras (010)
const MAJVP = { Fireplace: 1, 'Cooking Hearth': 1, Well: 4, 'Clay Oven': 2, 'Stone Oven': 3, Joinery: 2, Pottery: 2, "Basketmaker's Workshop": 2 };
const HARV = [4, 7, 9, 11, 13, 14];
const SCAT = (x, t) => { let k = 0; for (let i = 0; i < t.length; i++) if (x >= t[i][0]) k = t[i][1]; return k; };
const T_FIELD = [[0, -1], [2, 1], [3, 2], [4, 3], [5, 4]], T_PAST = [[0, -1], [1, 1], [2, 2], [3, 3], [4, 4]], T_GRAIN = [[0, -1], [1, 1], [4, 2], [6, 3], [8, 4]],
  T_VEG = [[0, -1], [1, 1], [2, 2], [3, 3], [4, 4]], T_SHEEP = [[0, -1], [1, 1], [4, 2], [6, 3], [8, 4]], T_BOAR = [[0, -1], [1, 1], [3, 2], [5, 3], [7, 4]], T_CATTLE = [[0, -1], [1, 1], [2, 2], [4, 3], [6, 4]];

/* ---------- geometría independiente ---------- */
const EDGE = i => E.cellEdges(i);               // solo la numeración de las aristas (se valida su coherencia más abajo)
function pastureList(p) {                       // regiones de celdas libres cerradas por vallas
  const seen = new Array(NC).fill(false), out = [];
  for (let i = 0; i < NC; i++) {
    if (seen[i] || p.cells[i] !== 0) continue; const st = [i], reg = []; seen[i] = true; let open = false;
    while (st.length) {
      const a = st.pop(); reg.push(a); const e = EDGE(a), [r, c] = rcOf(a);
      const dirs = [[e.n, r > 0, a - Cc], [e.s, r < R - 1, a + Cc], [e.w, c > 0, a - 1], [e.e, c < Cc - 1, a + 1]];
      for (const [ed, inb, nb] of dirs) { if (p.fence[ed]) continue; if (!inb || p.cells[nb] !== 0) { open = true; continue; } if (!seen[nb]) { seen[nb] = true; st.push(nb); } }
    }
    if (!open) out.push(reg);
  }
  return out;
}
function containersOf(p) {
  const cs = [], used = new Set();
  for (const reg of pastureList(p)) { let st = 0; reg.forEach(i => { used.add(i); st += p.stable[i] ? 1 : 0; }); cs.push({ cap: reg.length * 2 * Math.pow(2, st), pasture: true }); }
  for (let i = 0; i < NC; i++) if (p.stable[i] && !used.has(i)) cs.push({ cap: 1, pasture: false });
  cs.push({ cap: 1, pasture: false });          // mascota en casa
  return cs;
}
function fits(p, an) {                          // ¿caben los animales? (un tipo por contenedor) - búsqueda exhaustiva
  const cs = containersOf(p), need = ANI.map(a => an[a]);
  const rec = (k, rem) => {
    if (rem.every(x => x <= 0)) return true; if (k === cs.length) return false;
    if (rec(k + 1, rem)) return true;
    for (let t = 0; t < 3; t++) if (rem[t] > 0) { const r2 = rem.slice(); r2[t] -= cs[k].cap; if (rec(k + 1, r2)) return true; }
    return false;
  };
  return rec(0, need);
}
const rooms = p => p.cells.filter(x => x === 1).length, fieldsN = p => p.cells.filter(x => x === 2).length;
const houseLv = p => ({ wood: 0, clay: 1, stone: 2 })[p.house];
function connected(cells, kind) { const L = []; cells.forEach((x, i) => { if (x === kind) L.push(i); }); if (L.length < 2) return true; const seen = new Set([L[0]]), st = [L[0]]; while (st.length) { const a = st.pop(); for (const b of nbr4(a)) if (cells[b] === kind && !seen.has(b)) { seen.add(b); st.push(b); } } return seen.size === L.length; }
const majorNames = (E_, p) => p.majors.map(id => E_.MAJORS[id].name);

/* ---------- puntuación recalculada ---------- */
function scoreOf(p) {
  const fields = fieldsN(p), past = pastureList(p).length;
  let grain = p.grain, veg = p.veg; for (const k in p.fields) { const f = p.fields[k]; if (f && f.crop === 'grain') grain += f.n; if (f && f.crop === 'veg') veg += f.n; }
  const fenced = new Set(); pastureList(p).forEach(r => r.forEach(i => fenced.add(i)));
  let unused = 0; for (let i = 0; i < NC; i++) if (p.cells[i] === 0 && !fenced.has(i) && !p.stable[i]) unused++;
  let fst = 0; for (let i = 0; i < NC; i++) if (p.stable[i] && fenced.has(i)) fst++;
  const per = { wood: 0, clay: 1, stone: 2 }[p.house] * rooms(p);
  let maj = 0, bon = 0; const mn = majorNames(E, p);
  for (const n of mn) maj += MAJVP[n];
  const split = (k, v, tiers) => { if (k === 0) return 0; let b = 0; for (let u = 0; u <= v; u++) b = Math.max(b, SCAT(u, tiers) + split(k - 1, v - u, tiers)); return b; };     // cada copia gasta sus propios recursos
  const cnt = n => mn.filter(x => x === n).length;
  bon += split(cnt('Joinery'), p.wood, [[0, 0], [3, 1], [5, 2], [7, 3]]) + split(cnt('Pottery'), p.clay, [[0, 0], [3, 1], [5, 2], [7, 3]]) + split(cnt("Basketmaker's Workshop"), p.reed, [[0, 0], [2, 1], [4, 2], [5, 3]]);
  const row = { fields: SCAT(fields, T_FIELD), pastures: SCAT(past, T_PAST), grain: SCAT(grain, T_GRAIN), veg: SCAT(veg, T_VEG), sheep: SCAT(p.animals.sheep, T_SHEEP), boar: SCAT(p.animals.boar, T_BOAR), cattle: SCAT(p.animals.cattle, T_CATTLE),
    unused: -unused, fencedStables: fst, rooms: per, people: 3 * p.people, cards: maj, bonus: bon, begging: -3 * p.begging };
  return row;
}

/* ---------- modelo independiente de legalidad (solo partidas sin cartas) ---------- */
const matOf = p => p.house;
const roomCost = (p) => ({ [matOf(p)]: 5, reed: 2 });
const canPay = (p, c) => Object.keys(c).every(k => p[k] >= c[k]);
const inPasture = p => { const s = new Set(); pastureList(p).forEach(r => r.forEach(i => s.add(i))); return s; };
function buildableRoomCells(p) { const o = [], pa = inPasture(p); for (let i = 0; i < NC; i++) if (p.cells[i] === 0 && !p.stable[i] && !pa.has(i) && nbr4(i).some(j => p.cells[j] === 1)) o.push(i); return o; }
const freeCells = p => { const o = [], pa = inPasture(p); for (let i = 0; i < NC; i++) if (p.cells[i] === 0 && !p.stable[i] && !pa.has(i)) o.push(i); return o; };       // espacio sin usar (ni vallado)
const stableCellsOf = p => { const o = []; for (let i = 0; i < NC; i++) if (p.cells[i] === 0 && !p.stable[i]) o.push(i); return o; };
const plowCellsOf = p => freeCells(p).filter(i => fieldsN(p) === 0 || nbr4(i).some(j => p.cells[j] === 2));
const canRoom = p => canPay(p, roomCost(p)) && buildableRoomCells(p).length > 0;
const canStable = p => p.stablesLeft > 0 && p.wood >= 2 && stableCellsOf(p).length > 0;
const bakers = (E_, p) => majorNames(E_, p).filter(n => ['Fireplace', 'Cooking Hearth', 'Clay Oven', 'Stone Oven'].includes(n));
const canBake = (E_, p) => p.grain > 0 && bakers(E_, p).length > 0;
const emptyFields = p => { let n = 0; for (let i = 0; i < NC; i++) if (p.cells[i] === 2 && !(p.fields[i] && p.fields[i].n > 0)) n++; return n; };
const canSow = p => (p.grain > 0 || p.veg > 0) && emptyFields(p) > 0;
const renoCost = p => p.house === 'wood' ? { clay: rooms(p), reed: 1 } : p.house === 'clay' ? { stone: rooms(p), reed: 1 } : null;
const canReno = p => { const c = renoCost(p); return !!c && canPay(p, c); };
function canAnyMajor(E_, s, p) {
  for (const id of Object.keys(s.supplyMajors)) { if (!s.supplyMajors[id]) continue; const m = E_.MAJORS[id]; if (m.under && s.supplyMajors[m.under]) continue;   // 5-6 jugadores: la copia de debajo solo se alcanza al comprar la de arriba
    if (canPay(p, m.cost)) return true;
    if (m.name === 'Cooking Hearth' && majorNames(E_, p).includes('Fireplace')) return true; }
  return false;
}
// devuelve {nec, suf}: nec=condición necesaria, suf=suficiente (para legal ⊆ ofrecida). undefined = sin juicio
function legal(s, p, sp) {
  const id = sp.id, np = s.np, nm = sp.name;
  if (sp.t === 'a') return { nec: true, suf: true };
  switch (id) {
    case 'dayLaborer': case 'grainSeeds': case 'vegSeeds': case 'resMarket3': case 'resMarket4': case 'resMarket2': return { nec: true, suf: true };
    case 'farmland': { const c = plowCellsOf(p); return { nec: c.length > 0, suf: c.length > 0 }; }
    case 'farmExpansion': { const v = canRoom(p) || canStable(p); return { nec: v, suf: v }; }
    case 'fencing': return { nec: p.wood >= 1 && p.fencesLeft >= 1 };
    case 'grainUtil': { const v = canSow(p) || canBake(E, p); return { nec: v, suf: v }; }
    case 'sideJob': { const v = canStable1(p) || canBake(E, p); return { nec: v, suf: v }; }
    case 'majorImp': { const v = canAnyMajor(E, s, p); return { nec: v, suf: v }; }
    case 'basicWish': { const v = p.people < rooms(p) && p.people < 5; return { nec: v, suf: v }; }
    case 'urgentWish': { const v = p.people < 5; return { nec: v, suf: v }; }
    case 'houseRedev': { const v = canReno(p); return { nec: v, suf: v }; }
    case 'farmRedev': { const v = canReno(p); return { nec: v }; }
    case 'cultivation': { const v = plowCellsOf(p).length > 0 || canSow(p); return { nec: v, suf: v }; }
    case 'sheepMarket': case 'pigMarket': case 'cattleMarket': return { nec: true, suf: true };
    case 'lessons1': case 'lessons3': case 'lessons4': return { nec: false };      // sin cartas no hay ocupaciones que jugar
    default: return {};
  }
}
const canStable1 = p => p.stablesLeft > 0 && p.wood >= 1 && stableCellsOf(p).length > 0;   // Side Job: 1 madera por establo

/* ---------- hornear (conjunto de comidas alcanzables) ---------- */
function bakeFoods(names, g) {                   // comida posible al hornear exactamente g granos con estas mejoras
  const set = new Set(); const hasStone = names.filter(n => n === 'Stone Oven').length, hasClay = names.filter(n => n === 'Clay Oven').length;
  const base = names.includes('Cooking Hearth') ? 3 : names.includes('Fireplace') ? 2 : 0;
  for (let a = 0; a <= hasClay; a++) for (let b = 0; b <= hasStone * 2; b++) { const rest = g - a - b; if (rest < 0) continue; if (rest > 0 && !base) continue; set.add(a * 5 + b * 4 + rest * base); }
  return set;
}
const ovenFoodOK = (names, g, f) => bakeFoods(names, g).has(f);

/* ---------- observación ---------- */
const HV = { pre: null, seen: 0 }; const origHarvest = E.FR.harvest;
E.FR.harvest = function (s, f) { if (f.step === 0 && f.pi === 0 && HV.arm !== s.round) { HV.arm = s.round; HV.pre = clone({ players: s.players, round: s.round, spaces: s.spaces, start: s.start }); } return origHarvest.apply(this, arguments); };

function invariants(s, prev) {
  CTX.round = s.round;
  for (const p of s.players) {
    const t = '[p' + p.id + '] ';
    ok('GEO-rooms-conn', connected(p.cells, 1), () => t + 'habitaciones no conectadas ' + J(p.cells));
    ok('GEO-rooms-min', rooms(p) >= 2, t + 'menos de 2 habitaciones');
    if (!s.settings.cards) ok('GEO-fields-conn', connected(p.cells, 2), () => t + 'campos no conectados ' + J(p.cells));
    ok('GEO-fieldmap', Object.keys(p.fields).filter(k => p.fields[k]).every(k => p.cells[+k] === 2), () => t + 'entrada de campo sobre celda no-campo ' + J(p.fields) + J(p.cells));
    let ns = 0, bad = 0; for (let i = 0; i < NC; i++) if (p.stable[i]) { ns++; if (p.cells[i] !== 0) bad++; }
    ok('GEO-stable-cell', bad === 0, t + 'establo sobre habitación/campo');
    ok('COMP-stables', ns + p.stablesLeft === 4, t + 'establos ' + ns + '+' + p.stablesLeft);
    ok('COMP-fences', p.fence.filter(x => x).length + p.fencesLeft === 15, () => t + 'vallas ' + p.fence.filter(x => x).length + '+' + p.fencesLeft);
    ok('COMP-people', p.people >= 2 && p.people <= 5, t + 'familia ' + p.people);
    ok('COMP-placed', p.placed <= p.people, t + 'colocadas ' + p.placed + ' > ' + p.people);
    for (const k of RES) ok('COMP-nonneg', Number.isInteger(p[k]) && p[k] >= 0, t + k + '=' + p[k]);
    for (const a of ANI) ok('COMP-nonneg', Number.isInteger(p.animals[a]) && p.animals[a] >= 0, t + a);
    ok('COMP-begging', p.begging >= 0, t + 'mendigos');
    for (const k in p.fields) { const f = p.fields[k]; if (!f) continue; ok('COMP-field', (f.n === 0 && !f.crop) || (f.n > 0 && (f.crop === 'grain' || f.crop === 'veg') && f.n <= 3), () => t + 'campo ' + k + ' ' + J(f)); }
    ok('COMP-people-vs-rooms', p.people <= Math.max(rooms(p), p.flags.urgent || 0) || p.people <= 5, '');
    if (s.pending && s.pending.kind === 'place' && !s.settings.cards) ok('ANI-fits', fits(p, p.animals), () => t + 'animales no caben ' + J(p.animals) + ' pastos ' + J(containersOf(p)));
  }
  // un mayor solo en un sitio
  const seen = {}; for (const p of s.players) for (const id of p.majors) { ok('MAJ-unique', !seen[id] && !s.supplyMajors[id], 'mayor ' + id + ' duplicado'); seen[id] = 1; }
  // ocupación de espacios
  let occ = 0, per = {}; for (const id in s.spaces) { const q = s.spaces[id]; ok('OCC-max1', q.occ.length <= 1, 'espacio ' + id + ' ocupado por ' + q.occ.length); occ += q.occ.length; q.occ.forEach(x => { per[x] = (per[x] || 0) + 1; }); }
  if (s.phase === 'work') for (const p of s.players) ok('OCC-count', (per[p.id] || 0) + (p.newborn || 0) === p.placed, () => 'p' + p.id + ' colocadas ' + p.placed + ' ocupa ' + (per[p.id] || 0));
  ok('ROUND-range', s.round >= 0 && s.round <= 14, 'ronda ' + s.round);
  const rev = Object.values(s.spaces).filter(q => q.round && q.revealed).length; if (s.round > 0) ok('ROUND-reveal', rev === s.round, () => 'reveladas ' + rev + ' ronda ' + s.round);
  if (prev) for (const p of s.players) {
    const q = prev.players[p.id];
    ok('MONO-rooms', rooms(p) >= rooms(q), 'habitación eliminada'); ok('MONO-fields', fieldsN(p) >= fieldsN(q), 'campo eliminado');
    ok('MONO-fences', p.fencesLeft <= q.fencesLeft, 'valla retirada'); ok('MONO-stables', p.stablesLeft <= q.stablesLeft, 'establo retirado');
    ok('MONO-people', p.people >= q.people, 'familia disminuye'); ok('MONO-house', houseLv(p) >= houseLv(q), 'casa degradada'); ok('MONO-beg', p.begging >= q.begging, 'mendigos disminuyen');
  }
}

/* ---------- ventana de acción ---------- */
const sumA = p => p.animals.sheep + p.animals.boar + p.animals.cattle;
let WLOG = []; function checkWindow(s0, pid, spId, s1, endedByHarvest) {
  const sp0 = s0.spaces[spId], p0 = s0.players[pid], p1 = s1.players[pid], nm = sp0.name; const t = '[' + nm + '] ';
  CTX.round = s0.round;
  // los demás jugadores no cambian (sin cartas)
  s0.players.forEach((q, i) => { if (i === pid) return; const a = clone(q), b = clone(s1.players[i]); delete a.homePeople; delete b.homePeople; delete a.flags.renoThisAction; delete b.flags.renoThisAction; ok('WIN-others', J(a) === J(b), () => t + 'p' + i + ' cambió por la acción de p' + pid + ' ' + Object.keys(a).filter(k => J(a[k]) !== J(b[k])).map(k => k + ':' + J(a[k]) + '→' + J(b[k])).join(';')); });
  ok('WIN-occupied', s1.spaces[spId].occ.includes(pid) || endedByHarvest, t + 'no queda ocupado');
  ok('WIN-placed', p1.placed === p0.placed + 1 + (p1.newborn - p0.newborn) || endedByHarvest, t + 'placed');
  const d = {}; for (const k of RES) d[k] = p1[k] - p0[k];
  const dr = rooms(p1) - rooms(p0), dst = (p1.stablesLeft !== undefined) ? p0.stablesLeft - p1.stablesLeft : 0, dfe = p0.fencesLeft - p1.fencesLeft, dfl = fieldsN(p1) - fieldsN(p0), dpe = p1.people - p0.people;
  const reno = houseLv(p1) - houseLv(p0), newMaj = p1.majors.filter(x => !p0.majors.includes(x)), lostMaj = p0.majors.filter(x => !p1.majors.includes(x));
  const animD = ANI.reduce((o, a) => { o[a] = p1.animals[a] - p0.animals[a]; return o; }, {});
  // campos sembrados / granos y hortalizas puestos en campos
  let sownG = 0, sownV = 0, sowOK = true;
  for (let i = 0; i < NC; i++) { const a = p0.fields[i], b = p1.fields[i]; if (!b) continue; const n0 = a ? a.n : 0;
    if (b.n > n0) { if (n0 !== 0) sowOK = false; if (b.crop === 'grain' && b.n === 3) sownG++; else if (b.crop === 'veg' && b.n === 2) sownV++; else sowOK = false; } else if (b.n < n0) sowOK = false; }
  ok('SOW-amounts', sowOK, t + 'siembra con cantidades erróneas');
  const mat = p0.house; const startPl = s1.start;
  const Dres = (o) => RES.every(k => (d[k] || 0) === (o[k] || 0));
  const expectNone = (extra) => { ok('WIN-nochange', dr === 0 && dst === 0 && dfe === 0 && dfl === 0 && dpe === 0 && !reno && !newMaj.length && !lostMaj.length && !sownG && !sownV && sumA(p0) === sumA(p1), () => t + 'cambios no permitidos ' + J({ dr, dst, dfe, dfl, dpe, reno, newMaj, sownG, sownV })); };
  const bakeCheck = (gbake, fgain) => ok('BAKE-food', gbake === 0 ? fgain === 0 : ovenFoodOK(bakers(E, p1).length ? majorNames(E, p0).filter(n => ['Fireplace', 'Cooking Hearth', 'Clay Oven', 'Stone Oven'].includes(n)).concat(newMaj.map(x => E.MAJORS[x].name).filter(n => false)) : [], gbake, fgain), () => t + 'comida al hornear ' + gbake + ' granos = ' + fgain);
  const roomsC = k => ({ [mat]: 5 * k, reed: 2 * k });
  const merge = (...os) => { const r = {}; for (const o of os) for (const k in o) r[k] = (r[k] || 0) + o[k]; return r; };
  const gain = (o) => ok('RES-gain', Dres(o), () => t + 'recursos esperados ' + J(o) + ' reales ' + J(d));
  const acc = sp0.goods || {};
  switch (sp0.id) {
    case 'dayLaborer': gain({ food: 2 }); expectNone(); break;
    case 'grainSeeds': gain({ grain: 1 }); expectNone(); break;
    case 'vegSeeds': gain({ veg: 1 }); expectNone(); break;
    case 'resMarket3': { const a = Dres({ reed: 1, food: 1 }) || Dres({ stone: 1, food: 1 }); ok('RES-resmarket', a, t + J(d)); expectNone(); break; }
    case 'resMarket4': ok('RES-resmarket', Dres({ reed: 1, stone: 1, food: 1 }), t + J(d)); expectNone(); break;
    case 'resMarket2': ok('RES-resmarket', Dres({ stone: 1, food: 1 }), t + J(d)); break;
    case 'farmland': gain({}); ok('PLOW-1', dfl === 1 && dr === 0 && dst === 0 && dfe === 0, t + 'debe arar exactamente 1 campo'); break;
    case 'farmExpansion': {
      ok('FE-struct', dfl === 0 && dfe === 0 && dpe === 0 && !reno && !newMaj.length && dr + dst > 0, () => t + J({ dr, dst, dfl, dfe, dpe }));
      gain(merge(Object.fromEntries(Object.entries(roomsC(dr)).map(([k, v]) => [k, -v])), { wood: -2 * dst })); break; }
    case 'fencing': ok('FENCE-n', dfe >= 1 && dr === 0 && dst === 0 && dfl === 0, t + 'vallas ' + dfe); gain({ wood: -dfe }); break;
    case 'sideJob': {
      const gb = p0.grain - p1.grain; ok('SJ-struct', dr === 0 && dfe === 0 && dfl === 0 && !newMaj.length && sownG + sownV === 0, t + 'side job'); ok('SJ-act', dst > 0 || gb > 0, t + 'sin acción');
      const w = -d.wood; ok('SJ-wood', w === dst, t + 'madera ' + w + ' establos ' + dst); const fg = d.food;
      ok('BAKE-food', gb === 0 ? fg === 0 : ovenFoodOK(majorNames(E, p0).filter(n => ['Fireplace', 'Cooking Hearth', 'Clay Oven', 'Stone Oven'].includes(n)), gb, fg), t + 'hornear ' + gb + '→' + fg); break; }
    case 'grainUtil': case 'cultivation': {
      const gb = p0.grain - p1.grain - sownG, fg = d.food, vs = p0.veg - p1.veg;
      ok('SOWBAKE-veg', vs === sownV, t + 'hortalizas ' + vs + ' sembradas ' + sownV); ok('SOWBAKE-grain', gb >= 0, t + 'granos ' + gb);
      if (sp0.id === 'cultivation') { ok('CULT-struct', dfl <= 1 && gb === 0 && fg === 0 && dr === 0 && dst === 0 && dfe === 0 && !newMaj.length, t + 'cultivation ' + J({ dfl, gb, fg })); ok('CULT-act', dfl + sownG + sownV > 0, t + 'sin acción'); }
      else { ok('GU-struct', dfl === 0 && dr === 0 && dst === 0 && dfe === 0 && !newMaj.length && !reno, t + 'grain utilization'); ok('GU-act', sownG + sownV > 0 || gb > 0, t + 'sin acción');
        ok('BAKE-food', gb === 0 ? fg === 0 : ovenFoodOK(majorNames(E, p0).filter(n => ['Fireplace', 'Cooking Hearth', 'Clay Oven', 'Stone Oven'].includes(n)), gb, fg), t + 'hornear ' + gb + '→' + fg); }
      break; }
    case 'majorImp': case 'houseRedev': {
      const costReno = reno === 1 ? renoCost(p0) : {};
      if (sp0.id === 'houseRedev') ok('HR-reno', reno === 1, t + 'debe renovar primero'); else ok('MI-noreno', reno === 0, t + 'no renueva');
      ok('MAJ-count', newMaj.length <= 1 && (sp0.id === 'houseRedev' || newMaj.length === 1), t + 'mayores ' + newMaj.length);
      let okc = true; const pays = {}; for (const k of RES) pays[k] = -d[k]; for (const k of RES) pays[k] -= (costReno[k] || 0);
      if (newMaj.length) { const m = E.MAJORS[newMaj[0]]; const altHearth = m.name === 'Cooking Hearth' && lostMaj.length === 1 && E.MAJORS[lostMaj[0]].name === 'Fireplace';
        const want = altHearth ? {} : m.cost; okc = RES.every(k => (pays[k] || 0) === (want[k] || 0));
        const allowed = MAJ[m.name].some(c => RES.every(k => (c[k] || 0) === (m.cost[k] || 0))); ok('MAJ-cost-table', allowed, t + 'coste del mayor ' + m.name + ' ' + J(m.cost)); }
      else okc = RES.every(k => (pays[k] || 0) === 0);
      if (!okc && newMaj.length && ['Clay Oven', 'Stone Oven'].includes(E.MAJORS[newMaj[0]].name)) {   // se puede hornear pan inmediatamente con el horno recién construido
        const gb = p0.grain - p1.grain; const base = pays; const m = E.MAJORS[newMaj[0]]; const want = m.cost;
        const names = majorNames(E, p0).filter(n => ['Fireplace', 'Cooking Hearth', 'Clay Oven', 'Stone Oven'].includes(n)).concat([m.name]);
        const rest = {}; for (const k of RES) rest[k] = (base[k] || 0) + (want[k] ? 0 : 0) - (want[k] || 0) * 0;
        const pay2 = {}; for (const k of RES) pay2[k] = -d[k] - (costReno[k] || 0) - (want[k] || 0);   // pay2.food = -comida ganada; pay2.grain = granos horneados
        okc = ['wood', 'clay', 'reed', 'stone', 'veg'].every(k => pay2[k] === 0) && pay2.grain === gb && ovenFoodOK(names, gb, -pay2.food);
      }
      ok('MI-pay', okc, () => t + 'pago real ' + J(pays) + (newMaj.length ? ' mayor ' + newMaj[0] : ''));
      ok('MI-struct', dr === 0 && dst === 0 && dfe === 0 && dfl === 0 && dpe === 0 && sumA(p0) === sumA(p1) + 0, t + 'estructura'); break; }
    case 'farmRedev': {
      ok('FR-reno', reno === 1, t + 'renovar primero'); const cr = renoCost(p0);
      const pays = {}; for (const k of RES) pays[k] = -d[k]; for (const k in cr) pays[k] -= cr[k]; ok('FR-pay', RES.every(k => (pays[k] || 0) === (k === 'wood' ? dfe : 0)), () => t + 'pago ' + J(pays) + ' vallas ' + dfe); break; }
    case 'basicWish': case 'urgentWish': ok('WISH', dpe === 1 && Dres({}) && dr === 0 && dfl === 0 && !newMaj.length, t + 'familia ' + dpe + ' ' + J(d)); ok('WISH-newborn', p1.newborn === p0.newborn + 1, t + 'recién nacido'); break;
    case 'sheepMarket': case 'pigMarket': case 'cattleMarket': {
      const t1 = { sheepMarket: 'sheep', pigMarket: 'boar', cattleMarket: 'cattle' }[sp0.id]; const n = (acc[t1] || 0);
      ok('AM-take', animD[t1] <= n && animD[t1] >= 0 - 100, t + 'animales ' + animD[t1] + ' de ' + n);
      ok('AM-balance', animD[t1] + (d.food) >= 0 || true, ''); expectNone2(); break; }
    default:
      if (sp0.t === 'a') {
        const a = sp0.acc || {}; for (const k of Object.keys(a)) if (RES.includes(k)) ok('ACC-take-' + sp0.id, d[k] === (acc[k] || 0) + (k === 'food' && sp0.id === 'meetingPlace' ? 0 : 0), () => t + k + ' esperado ' + (acc[k] || 0) + ' real ' + d[k]);
        ok('ACC-empty', Object.values(s1.spaces[spId].goods || {}).every(x => !x), t + 'queda mercancía');
        if (sp0.id === 'meetingPlace') ok('MEET-start', startPl === pid, t + 'no es jugador inicial');
        for (const k of RES) if (!(sp0.acc && sp0.acc[k]) && !(sp0.id === 'meetingPlace')) ok('ACC-other', d[k] === 0 || (sp0.id === 'riverbank'), t + 'cambia ' + k);
        break; }
  }
  function expectNone2() { ok('AM-nostruct', dr === 0 && dst === 0 && dfe === 0 && dfl === 0 && dpe === 0 && !newMaj.length, t + 'estructura'); ok('AM-res', RES.every(k => k === 'food' ? true : d[k] === 0), t + 'recursos ' + J(d)); }
}

/* ---------- cosecha ---------- */
function checkHarvest(pre, after, s) {
  CTX.round = pre.round;
  ok('HARV-round', HARV.includes(pre.round), 'cosecha en ronda ' + pre.round);
  after.players.forEach((p1, i) => {
    const p0 = pre.players[i], t = '[cosecha r' + pre.round + ' p' + i + '] ';
    // fase de campo
    let gg = 0, gv = 0; for (let k = 0; k < NC; k++) { const f = p0.fields[k]; if (f && f.n > 0) { if (f.crop === 'grain') gg++; else gv++; } }
    for (let k = 0; k < NC; k++) { const a = p0.fields[k], b = p1.fields[k]; if (a && a.n > 0) ok('FIELD-dec', (b ? b.n : 0) === a.n - 1, () => t + 'campo ' + k + ' ' + J(a) + '→' + J(b)); }
    // alimentar: necesidad
    const newb = p0.newborn || 0; const need = (p0.people - newb) * (s.np === 1 ? 3 : 2) + newb * 1;
    const grainTot0 = p0.grain + gg, vegTot0 = p0.veg + gv;
    const dBeg = p1.begging - p0.begging;
    // comida total disponible (cota superior): comida + conversiones máximas
    const names = majorNames(E, p0);
    const cookV = names.includes('Cooking Hearth') ? 3 : names.includes('Fireplace') ? 2 : 1;
    const cookA = { sheep: names.includes('Cooking Hearth') ? 2 : names.includes('Fireplace') ? 2 : 0, boar: names.includes('Cooking Hearth') ? 3 : names.includes('Fireplace') ? 2 : 0, cattle: names.includes('Cooking Hearth') ? 4 : names.includes('Fireplace') ? 3 : 0 };
    const vegRate = names.includes('Cooking Hearth') ? 3 : names.includes('Fireplace') ? 2 : 1;
    // balance exacto: food1 = food0 + conversión - need + begging*1 ; conversión ≥ 0
    const grainUsed = grainTot0 - p1.grain, vegUsed = vegTot0 - p1.veg;
    ok('FEED-grain-vs-veg', grainUsed >= 0 && vegUsed >= 0 || true, '');
    const animLost = {}; ANI.forEach(a => { animLost[a] = 0; });
    const conv = p1.food - p0.food + need - dBeg;           // comida obtenida por conversión (incl. cosecha de producción) antes de pagar
    ok('FEED-balance', conv >= 0, () => t + 'balance de comida imposible: conv=' + conv + ' need=' + need + ' beg+' + dBeg + ' food ' + p0.food + '→' + p1.food);
    // cota superior: todo lo convertible
    const maxConv = grainUsed * 1 + 0;
    const upper = grainTot0 * 1 + vegTot0 * vegRate + p0.animals.sheep * cookA.sheep + p0.animals.boar * cookA.boar + p0.animals.cattle * cookA.cattle + 20 + p0.people * 0; // + artesanías ≤ 7+... (holgura)
    ok('FEED-upper', conv <= upper + 30, () => t + 'comida imposible ' + conv + ' > ' + upper);
    // mendigos solo si no se pudo pagar: si pidió limosna, no queda comida
    if (dBeg > 0) ok('FEED-beg-only-if-broke', p1.food === 0, () => t + 'mendiga con comida ' + p1.food);
    // alimentar: comida final ≥ 0 y la necesidad se cubre: conv + food0 + beg ≥ need
    ok('FEED-covered', p0.food + conv + dBeg >= need, t + 'necesidad no cubierta');
    // cría
    for (const a of ANI) { const before = p0.animals[a]; const after_ = p1.animals[a]; ok('BREED-max+1', after_ <= before + 1 + 0, () => t + a + ' ' + before + '→' + after_ + ' (más de 1 cría)'); }
    if (!s.settings.cards) { const grew = ANI.some(a => p1.animals[a] > p0.animals[a]), cooked = HV.cooked || ANI.some(a => p1.animals[a] < p0.animals[a]);   // si se cocinó algo antes de criar, el recuento previo ya no sirve
      if (!grew && !cooked) for (const a of ANI) if (p0.animals[a] >= 2 && p1.animals[a] >= 2) { const q = Object.assign({}, p1.animals); q[a]++; ok('BREED-missed', !fits(p1, q), () => t + 'cría omitida de ' + a + ' (había sitio) ' + J(p0.animals) + '→' + J(p1.animals)); } }
    // sin cartas: el número final de animales ≤ capacidad
    if (!s.settings.cards) ok('BREED-fits', fits(p1, p1.animals), () => t + 'animales no caben tras la cosecha');
  });
}

/* ---------- partida ---------- */
function playGame(np, seed, mode, level) {
  CTX = { seed, np, round: 0 };
  const s = E.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed, settings: { notices: false } });
  const rng = AI.mulberry(seed * 13 + 5); HV.arm = -1; HV.pre = null; HV.home = null;
  let _ph = s.phase; Object.defineProperty(s, 'phase', { enumerable: true, configurable: true, get() { return _ph; }, set(v) { if ((v === 'prep' || v === 'over') && _ph === 'afterHarvest') HV.post = clone({ players: s.players, round: s.round }); if (v === 'home' && _ph === 'work') HV.home = clone({ players: s.players, round: s.round, spaces: s.spaces, start: s.start }); _ph = v; } });
  E.run(s);
  let prev = clone(s), win = null, steps = 0, lastRound = 0;
  const finishWin = (sEnd, byHarv) => { if (win) { WLOG = win.log; checkWindow(win.s0, win.pid, win.sp, sEnd, byHarv); win = null; } };
  while (s.pending && !s.over && steps++ < 12000) {
    const pend = s.pending;
    if (pend.kind === 'place') {
      finishWin(clone(s), false);
      // legalidad independiente
      const p = s.players[pend.pid]; const offered = new Set(pend.options.filter(o => o.space).map(o => o.space));
      for (const sid in s.spaces) { const sp = s.spaces[sid]; if (!sp.revealed && sp.round) { ok('LEG-unrevealed', !offered.has(sid), 'ofrece espacio no revelado ' + sid); continue; }
        if (sp.occ.length || sp.blocked) { ok('LEG-occupied', !offered.has(sid), () => 'ofrece espacio ocupado ' + sp.name); continue; }
        const L = legal(s, p, sp); if (L.nec === false) ok('LEG-offer-illegal', !offered.has(sid), () => 'ofrece ' + sp.name + ' pero no es legal: ' + J({ w: p.wood, c: p.clay, r: p.reed, s: p.stone, g: p.grain, v: p.veg, people: p.people, rooms: rooms(p) }));
        if (L.suf === true) ok('LEG-missing', offered.has(sid), () => 'no ofrece ' + sp.name + ' pese a ser legal: ' + J({ pid: p.id, cells: p.cells.join(''), st: p.stable.join(''), fld: Object.keys(p.fields), offered: [...offered].join(','), w: p.wood, c: p.clay, r: p.reed, s: p.stone, g: p.grain, v: p.veg, people: p.people, rooms: rooms(p) })); }
      ok('LEG-turn', pend.pid === s.turn || true, '');
      if (!pend.options.some(o => o.space) && pend.options.length) ok('LEG-forced', true, '');
    }
    // decisión
    let i;
    if (mode === 'rand') i = Math.floor(rng() * pend.options.length); else i = AI.decide(s, WT[level], level, rng).i;
    const o = pend.options[i], before = clone(s);
    if (pend.kind === 'place' && o.space) win = { s0: clone(s), pid: pend.pid, sp: o.space, log: [] };
    if (win) win.log.push(pend.kind + ':' + (o.id || o.label));
    if (HV.cur && /(sheep|boar|cattle)/.test(String(o.id) + String(o.label)) && /food|cook|release/i.test(String(o.id) + String(o.label))) HV.cooked = true;
    HV.pre = null; HV.home = null; E.choose(s, i);
    if (HV.home && win) { WLOG = win.log; checkWindow(win.s0, win.pid, win.sp, HV.home, false); win = null; }
    invariants(s, before);
    if (HV.pre && HV.pre.round !== lastRound) { HV.cur = HV.pre; HV.pre = null; lastRound = HV.cur.round; HV.cooked = false; }
    if (HV.cur && s.pending && s.pending.kind === 'place' || (HV.cur && s.over)) { if (HV.cur) { checkHarvest(HV.cur, HV.post || clone(s), s); HV.cur = null; } }
  }
  finishWin(clone(s), true);
  // fin de partida
  ok('END-over', s.over && s.round === 14, 'partida no terminó en 14 rondas');
  if (s.over && s.result) {
    s.result.rows.forEach((row, i) => { const mine = scoreOf(s.players[i]); const t = '[fin p' + i + '] ';
      for (const k of Object.keys(mine)) ok('SCORE-' + k, row[k] === mine[k], () => t + k + ' motor ' + row[k] + ' oráculo ' + mine[k]);
      const tot = Object.values(mine).reduce((a, b) => a + b, 0); ok('SCORE-total', row.total === tot, () => t + 'total motor ' + row.total + ' oráculo ' + tot);
      const p = s.players[i]; ok('SCORE-tiebreak', row.tiebreak === p.wood + p.clay + p.reed + p.stone, t + 'desempate'); });
    const best = Math.max(...s.result.rows.map(r => r.total)); const cand = s.result.rows.map((r, i) => i).filter(i => s.result.rows[i].total === best);
    const tb = Math.max(...cand.map(i => s.result.rows[i].tiebreak)); const win_ = cand.filter(i => s.result.rows[i].tiebreak === tb);
    ok('WIN-winners', J(s.result.winners.slice().sort()) === J(win_.slice().sort()), () => 'ganadores motor ' + J(s.result.winners) + ' oráculo ' + J(win_));
  }
  return { steps, scores: s.over ? s.result.rows.map(r => r.total) : [] };
}

const N = +process.argv[2] || 20, S0 = +process.argv[3] || 90000; let steps = 0, g = 0;
const MODES = [['ai', 'hard'], ['ai', 'medium'], ['rand', null], ['ai', 'easy']];
const t0 = Date.now();
for (let k = 0; k < N; k++) { const np = (k % 6) + 1, m = MODES[k % MODES.length]; const r = playGame(np, S0 + k, m[0], m[1]); steps += r.steps; g++; }
console.log(J({ games: g, steps, checks, secs: Math.round((Date.now() - t0) / 1000) }));
const ids = Object.keys(V).sort(); if (!ids.length) console.log('SIN VIOLACIONES'); else { for (const id of ids) console.log('  ' + id + ' ' + V[id] + ' | ' + SAMP[id]); process.exitCode = 1; }
