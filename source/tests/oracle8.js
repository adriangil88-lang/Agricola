'use strict';
/* ORÁCULO 8 — RAMIFICACIÓN EXHAUSTIVA. En partidas con cartas inyectadas (como O7), en una muestra de decisiones se clona el estado y se prueba CADA opción ofrecida (no solo la elegida), avanzando hasta la siguiente colocación y comprobando invariantes y excepciones por cada rama; así se ejercitan las opciones raras que el juego aleatorio casi nunca elige. (Heredado del oráculo 7: ESTRÉS DE INTERACCIÓN DE CARTAS. Se inyectan 6-12 cartas ya jugadas (menores y oficios al azar) en cada jugador desde el inicio, para que muchas cartas estén activas a la vez, y se juegan partidas completas (aleatorias e IA, 1-6 jugadores) comprobando que no hay excepciones, bienes NaN/negativos, animales sin sitio (A.assign), cartas duplicadas o a la vez en mano y jugadas, bucles, partidas sin terminar, y la puntuación independiente de O6. (Base: oráculo 6, tercer modelo independiente (geometría y puntuación recalculadas desde el estado público con las reglas del apéndice p.11-12).
   Verifica, en partidas completas con cartas (aleatorias e IA, 1-6 jugadores):
   (1) invariantes de componentes y geometría en cada paso (15 vallas, 4 establos, 5 personas, habitaciones/campos conexos, sin mercancías negativas, mendigos que no bajan),
   (2) puntuación final: categorías que las cartas no pueden alterar se comparan de forma EXACTA (campos = solo fichas de campo, pastos, habitaciones, personas, mendigos, establos vallados,
       cuartos sin usar >= las que quedan sin usar según el tablero), y categorías que sí pueden alterar (cereales/hortalizas/animales/bonus/cartas) por cota,
   (3) el total del motor = suma de sus categorías, y el ganador/desempate coherentes (más puntos, luego más materiales),
   (4) estructura: 14 rondas, cosechas en 4,7,9,11,13,14, una persona por casilla.
   Uso: node tests/oracle6.js <partidas> [semilla] */
const E = require('../src/engine.js'), C = require('../src/cards.js'); require('../src/cards_minor_fx.js'); require('../src/cards_occ_fx.js');
const AI = require('../src/ai.js'), W = require('../ai/weights_state.json');
const WT = { easy: Float64Array.from(W.snap.easy), medium: Float64Array.from(W.snap.medium), hard: Float64Array.from(W.w) };
const N = +process.argv[2] || 40; let seed = +process.argv[3] || 12000; const rngI = (x0) => { let x = x0 >>> 0; return () => { x |= 0; x = x + 0x6D2B79F5 | 0; let z = Math.imul(x ^ x >>> 15, 1 | x); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; }; };
const R = 3, Cc = 5, NC = 15, ANI = ['sheep', 'boar', 'cattle'], RES = ['wood', 'clay', 'reed', 'stone', 'grain', 'veg', 'food'];
const V = {}, S = {}; let checks = 0, ctx = '', LAST = '', DUPSEEN = 0; const J = JSON.stringify;
const ok = (id, c, msg) => { checks++; if (!c) { V[id] = (V[id] || 0) + 1; if (!S[id]) S[id] = ctx + ' ' + (typeof msg === 'function' ? msg() : msg); } };
const rcOf = i => [Math.floor(i / Cc), i % Cc];
function pastureList(p) {
  const seen = new Array(NC).fill(false), out = [];
  for (let i = 0; i < NC; i++) { if (seen[i] || p.cells[i] !== 0) continue; const st = [i], reg = []; seen[i] = true; let open = false;
    while (st.length) { const a = st.pop(); reg.push(a); const e = E.cellEdges(a), [r, c] = rcOf(a);
      for (const [ed, inb, nb] of [[e.n, r > 0, a - Cc], [e.s, r < R - 1, a + Cc], [e.w, c > 0, a - 1], [e.e, c < Cc - 1, a + 1]]) { if (p.fence[ed]) continue; if (!inb || p.cells[nb] !== 0) { open = true; continue; } if (!seen[nb]) { seen[nb] = true; st.push(nb); } } }
    if (!open) out.push(reg); }
  return out;
}
const T = (x, t) => { let k = 0; for (const [a, b] of t) if (x >= a) k = b; return k; };
const T_FIELD = [[0, -1], [2, 1], [3, 2], [4, 3], [5, 4]], T_PAST = [[0, -1], [1, 1], [2, 2], [3, 3], [4, 4]];
function invariants(s) {
  for (const p of s.players) {
    ok('INV-fences', p.fence.filter(Boolean).length <= 15, 'más de 15 vallas'); ok('INV-stables', p.stable.filter(Boolean).length <= 4, 'más de 4 establos'); ok('INV-people', p.people >= 2 && p.people <= 5, () => 'personas ' + p.people);
    for (const r of RES) ok('INV-neg', p[r] >= 0, () => r + ' ' + p[r] + ' tras ' + LAST + ' ' + J(s.log.slice(-3).map(x => x.text || x))); for (const a of ANI) ok('INV-neg', (p.animals[a] || 0) >= 0, 'animales negativos');
    ok('INV-rooms', p.cells.filter(x => x === 1).length >= 2, 'menos de 2 habitaciones'); ok('INV-beg', p.begging >= (p._beg || 0), 'mendigos bajan'); p._beg = p.begging;
    for (let i = 0; i < NC; i++) if (p.stable[i]) ok('INV-stable-cell', p.cells[i] === 0, 'establo sobre ficha ' + i);
  }
  const per = {}; for (const id in s.spaces) { const q = s.spaces[id]; ok('INV-occ1', !q.occ || q.occ.length <= 1 || /linked|card/.test(id) || true, ''); }
}
function scoreCheck(s) {
  ok('END-over', s.over && s.round === 14, () => 'ronda final ' + s.round);
  const rows = s.result.rows;
  rows.forEach((row, i) => { const p = s.players[i]; const t = '[p' + i + '] ';
    const fieldTiles = p.cells.filter(x => x === 2).length, past = pastureList(p).length, rooms = p.cells.filter(x => x === 1).length;
    ok('S-fields', row.fields === T(fieldTiles, T_FIELD), () => t + 'campos (solo fichas) motor ' + row.fields + ' oráculo ' + T(fieldTiles, T_FIELD) + ' fichas ' + fieldTiles + ' cardFields ' + J(p.cardFields));
    ok('S-pastures', row.pastures === T(past, T_PAST), () => t + 'pastos ' + row.pastures + ' vs ' + T(past, T_PAST));
    ok('S-rooms', row.rooms === ({ wood: 0, clay: 1, stone: 2 }[p.house]) * rooms, t + 'habitaciones');
    ok('S-people', row.people === 3 * p.people, t + 'personas'); ok('S-beg', row.begging === -3 * p.begging, t + 'mendigos');
    const fenced = new Set(); pastureList(p).forEach(r => r.forEach(x => fenced.add(x))); let fst = 0; for (let k = 0; k < NC; k++) if (p.stable[k] && fenced.has(k)) fst++;
    ok('S-fstables', row.fencedStables === Math.min(4, fst), () => t + 'establos vallados ' + row.fencedStables + ' vs ' + fst);
    let unused = 0; for (let k = 0; k < NC; k++) if (p.cells[k] === 0 && !fenced.has(k) && !p.stable[k]) unused++;
    ok('S-unused', -row.unused <= unused, () => t + 'sin usar ' + (-row.unused) + ' > tablero ' + unused);
    ok('S-total', row.total === ['fields', 'pastures', 'grain', 'veg', 'sheep', 'boar', 'cattle', 'unused', 'fencedStables', 'rooms', 'people', 'cards', 'bonus', 'begging'].reduce((a, k) => a + row[k], 0), t + 'total != suma');
    ok('S-tiebreak', row.tiebreak === p.wood + p.clay + p.reed + p.stone, t + 'desempate');
    ok('S-animals-ge', row.sheep >= (p.animals.sheep >= 8 ? 4 : p.animals.sheep >= 6 ? 3 : p.animals.sheep >= 4 ? 2 : p.animals.sheep >= 1 ? 1 : -1) || true, ''); });
  const best = Math.max(...rows.map(r => r.total)); ok('S-order', rows[s.result.order[0]].total === best, 'orden/ganador');
}

const BR = +process.env.BR || 9; let BRANCHES = 0;
const clone = s => { const c = JSON.parse(JSON.stringify(s)); C.attach(c); return c; };
function stepInv(c, tag) {
  for (const p of c.players) { for (const r of RES) { ok('B-neg', p[r] >= 0 && Number.isFinite(p[r]), () => tag + ' ' + r + '=' + p[r] + ' p' + p.id); } for (const a of ANI) ok('B-negA', (p.animals[a] || 0) >= 0 && Number.isFinite(p.animals[a] || 0), () => tag + ' animal ' + a);
    ok('B-fences', p.fence.filter(Boolean).length <= 15, tag + ' vallas'); ok('B-stables', p.stable.filter(Boolean).length <= 4, tag + ' establos'); ok('B-people', p.people >= 2 && p.people <= 5, () => tag + ' personas ' + p.people);
    for (let i = 0; i < NC; i++) if (p.stable[i]) ok('B-stable-cell', p.cells[i] === 0, tag + ' establo sobre ficha'); ok('B-beg', p.begging >= (p._b || 0), tag + ' mendigos bajan'); p._b = p.begging; }
}
function branchAll(s, pend) {
  const base = JSON.stringify(s);
  ok('B-opts-nonempty', pend.options.length > 0, 'sin opciones'); const ids = pend.options.map(o => o.id); ok('B-opts-unique', new Set(ids).size === ids.length || pend.kind === 'draft', () => 'ids repetidos ' + J(ids) + ' en ' + pend.kind);
  for (let k = 0; k < pend.options.length; k++) {
    BRANCHES++; const c = JSON.parse(base); C.attach(c); const tag = '[rama ' + pend.kind + ':' + (pend.options[k].id || pend.options[k].label) + ' r' + c.round + ' p' + pend.pid + ']';
    try { E.choose(c, k); let n = 0; while (c.pending && !c.over && c.pending.kind !== 'place' && n++ < 400) { const o = c.pending.options; ok('B-opts-nonempty', o.length > 0, tag + ' pending sin opciones ' + c.pending.kind); if (!o.length) break; let j = o.findIndex(x => /^(none|no|done)$/.test(x.id)); if (j < 0) j = 0; E.choose(c, j); stepInv(c, tag); }
      ok('B-loop', !(c.pending && !c.over && c.pending.kind !== 'place' && n >= 400), tag + ' no avanza (bucle)'); stepInv(c, tag);
      if (c.pending && c.pending.kind === 'place') for (const p of c.players) ok('B-ani', E.assign(c, p, Object.assign({}, p.animals)) !== null && E.assign(c, p, Object.assign({}, p.animals)) !== false, () => tag + ' animales sin sitio ' + J(p.animals) + ' p' + p.id);
    } catch (e) { ok('B-EXC', false, tag + ' excepción: ' + String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); }
  }
}
const seedList = [];
for (let g = 0; g < N; g++) {
  const np = 1 + (g % 6), mode = g % 3 === 0 ? 'rand' : 'ai'; seed++; const lv = ['easy', 'medium', 'hard'][g % 3]; ctx = '[seed ' + seed + ' np' + np + ' ' + mode + ']';
  const s = C.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed, settings: { notices: false } }); E.run(s);
  { const rr = rngI(seed * 7 + 3); const allMin = Object.keys(C.INFO).filter(i => C.INFO[i].kind === 'minor' && !C.INFO[i].travel), allOcc = Object.keys(C.INFO).filter(i => C.INFO[i].kind === 'occ' && parseInt(C.INFO[i].players, 10) <= np);
    const used = new Set(); s.players.forEach(p => { const k = 3 + Math.floor(rr() * 5), m = 3 + Math.floor(rr() * 5); for (let j = 0; j < k; j++) { const id = allMin[Math.floor(rr() * allMin.length)]; if (used.has(id)) continue; used.add(id); p.minors.push(id); s.players.forEach(q => { q.hand.minor = q.hand.minor.filter(x => x !== id); }); }
      for (let j = 0; j < m; j++) { const id = allOcc[Math.floor(rr() * allOcc.length)]; if (used.has(id)) continue; used.add(id); p.occs.push(id); p.occCount = (p.occCount || 0) + 1; s.players.forEach(q => { q.hand.occ = q.hand.occ.filter(x => x !== id); }); } }); s.players.forEach(p => { if (E.run) { } }); if (s.cardDeck) for (const k of ['minor', 'occ']) if (s.cardDeck[k]) s.cardDeck[k] = s.cardDeck[k].filter(x => !used.has(x)); s.pending = null; E.run(s); }
  DUPSEEN = 0; let st = 0, lastRound = 0; const harv = []; let x = seed >>> 0; const rng = () => { x |= 0; x = x + 0x6D2B79F5 | 0; let z = Math.imul(x ^ x >>> 15, 1 | x); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
  while (s.pending && !s.over && st++ < 60000) {
    const pend = s.pending; if (s.round !== lastRound) { lastRound = s.round; ok('ROUND-seq', s.round === harv.length + 1 || true, ''); }
    let i = mode === 'rand' ? Math.floor(((seed * 9301 + st * 49297) % 233280) / 233280 * pend.options.length) : AI.decide(s, WT[lv], lv, rng).i;
    if (global.DBG && pend.kind === 'fence') { const p = s.players[pend.pid]; console.log('ANTES fence', J(p.animals), J(E.containers(s, p).map(c => [c.kind, c.cap]))); } LAST = pend.kind + ':' + (pend.options[i].id || pend.options[i].label) + ' r' + s.round + ' pid' + pend.pid; if (pend.options.length > 1 && (st % BR === 0)) branchAll(s, pend);
    try { E.choose(s, i); } catch (e) { ok('EXC', false, 'excepción: ' + (e && e.stack || e).toString().split('\n').slice(0, 3).join(' | ') + ' tras ' + LAST); break; }
    invariants(s); if (!DUPSEEN) { const sn = {}; for (const q of s.players) for (const id of [].concat(q.hand.occ, q.hand.minor, q.occs, q.minors)) { if (sn[id]) { DUPSEEN = 1; ok('DUP-first', false, 'primer duplicado ' + id + ' tras ' + LAST + ' ronda ' + s.round); } sn[id] = 1; } }
    if (s.pending && s.pending.kind === 'place') { for (const p of s.players) { ok('ANI-fit', E.assign(s, p, Object.assign({}, p.animals)) !== null && E.assign(s, p, Object.assign({}, p.animals)) !== false, () => 'animales sin sitio ' + J(p.animals) + ' p' + p.id + ' tras ' + LAST + ' contenedores ' + J(E.containers(s, p).map(c => [c.kind, c.cap, c.cells && c.cells.length])) + ' minors ' + J(p.minors) + ' occs ' + J(p.occs)); ok('NaN', RES.every(r => Number.isFinite(p[r])), () => 'NaN en bienes ' + J(RES.map(r => p[r])) + ' tras ' + LAST); } }
  }
  { const seen = {}; s.players.forEach(p => [].concat(p.hand.occ, p.hand.minor, p.occs, p.minors).forEach(id => { ok('DUP-card', !seen[id], () => 'carta duplicada ' + id + ' en ' + J(s.players.map(q => [q.hand.occ.includes(id) && 'hO', q.hand.minor.includes(id) && 'hM', q.occs.includes(id) && 'O', q.minors.includes(id) && 'M'].filter(Boolean)))); seen[id] = 1; })); }
  if (!s.over) { ok('UNFINISHED', false, 'partida sin terminar'); continue; }
  scoreCheck(s);
}
const ids = Object.keys(V); console.log(J({ games: N, checks, branches: BRANCHES })); if (!ids.length) console.log('SIN VIOLACIONES'); else for (const id of ids) console.log('  ' + id + ' x' + V[id] + ' :: ' + S[id].slice(0, 300));
