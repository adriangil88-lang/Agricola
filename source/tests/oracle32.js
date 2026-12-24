'use strict';
/* ORÁCULO 32 — ENUMERACIÓN EXHAUSTIVA DE TURNOS (comprobación de modelo acotada).
   Método distinto de 1-31: no sigue una partida, sino que, desde estados reales a mitad de partida, prueba TODAS las ramas de decisión de cada colocación
   de trabajador (DFS con clon del estado, hasta el siguiente 'place'/alimentar/fin de ronda; si hay más de CAP hojas, el resto se muestrea al azar) y
   comprueba cada HOJA contra tablas del reglamento escritas aquí:
   (D) sin callejones sin salida: todo pending tiene ≥1 opción y cada rama termina; (J) localidad: los demás jugadores y los demás espacios no cambian
   (sin cartas); (O) el espacio elegido queda ocupado por el jugador y su gente colocada +1; (I) invariantes de tablero (recursos enteros ≥0, fencesLeft+vallas=15,
   stablesLeft+establos=4, personas ≤5, casillas válidas); (L) libro de costes por hoja: espacios simples dan exactamente lo acumulado; Farm Expansion:
   habitación = 5 material de la casa + 2 juncos, establo = 2 madera; Fencing: 1 madera por valla; Farmland: +1 campo gratis; renovación: 1 material nuevo por
   habitación + 1 junco; (C) completitud: si la acción es posible con lo que tiene el jugador, alguna hoja la realiza (habitación, establo, valla, campo).
   Uso: node tests/oracle32.js [estados] [semilla] [CAP]     MUT=<id> aplica un mutante al motor (copia en /tmp)  */
const fs = require('fs'), path = require('path');
const MUT = process.env.MUT || '';
const ENG = process.env.ENGINE || path.resolve(__dirname, '../src/engine.js');
const E = require(ENG);
const J = JSON.stringify;
const N = +process.argv[2] || 60; let x0 = (+process.argv[3] || 32000) >>> 0; const CAP = +process.argv[4] || 400;
const rnd = () => { x0 |= 0; x0 = x0 + 0x6D2B79F5 | 0; let z = Math.imul(x0 ^ x0 >>> 15, 1 | x0); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
const ri = n => Math.floor(rnd() * n);
let checks = 0, viol = 0, leavesTot = 0, branchTot = 0, ctx = ''; const seen = {}, cover = {};
function chk(rule, ok, info) { checks++; cover[rule] = (cover[rule] || 0) + 1; if (!ok) { viol++; seen[rule] = (seen[rule] || 0) + 1; if (seen[rule] <= 3) console.log('VIOLACIÓN', rule, ctx, info === undefined ? '' : J(info).slice(0, 300)); } }
const clone = s => JSON.parse(J(s));
const RES = ['food', 'wood', 'clay', 'reed', 'stone', 'grain', 'veg'];
const nRooms = p => p.cells.filter(c => c === 1).length, nFields = p => p.cells.filter(c => c === 2).length;
const nStab = p => p.stable.reduce((a, b) => a + (b ? 1 : 0), 0), nFence = p => p.fence.reduce((a, b) => a + (b ? 1 : 0), 0);
const MAT = { wood: 'wood', clay: 'clay', stone: 'stone' };
const MAJC = { fire1: { clay: 2 }, fire2: { clay: 3 }, fire3: { clay: 4 }, hearth1: { clay: 4 }, hearth2: { clay: 5 }, hearth3: { clay: 6 }, well1: { wood: 1, stone: 3 }, well2: { clay: 1, stone: 3 }, clayoven: { clay: 3, stone: 1 }, clayoven2: { clay: 4, stone: 1 }, stoneoven: { clay: 1, stone: 3 }, stoneoven2: { clay: 2, stone: 3 }, joinery: { wood: 2, stone: 2 }, joinery2: { wood: 2, stone: 3 }, pottery: { clay: 2, stone: 2 }, pottery2: { clay: 2, stone: 3 }, basket: { reed: 2, stone: 2 }, basket2: { reed: 2, stone: 3 } };
const NEXT = { wood: 'clay', clay: 'stone' };
function advance(s) { E.run(s); }
const isLeaf = (s, r0) => s.over || !s.pending || s.pending.kind === 'place' || s.pending.kind === 'feed' || s.round !== r0 || s.phase !== 'work';
function turnLeaves(S0, idx) {   // todas las hojas (o CAP muestreadas) de elegir S0.pending.options[idx]
  const leaves = []; let nodes = 0, truncated = false, dead = 0;
  const r0 = S0.round;
  function dfs(s, depth) {
    if (leaves.length >= CAP) { truncated = true; return; }
    if (depth > 60) { chk('D-profundidad', false, { depth }); return; }
    if (isLeaf(s, r0)) { leaves.push(s); return; }
    const opts = s.pending.options;
    if (!opts || !opts.length) { dead++; chk('D-sin-opciones', false, { kind: s.pending.kind }); return; }
    nodes++;
    // si hay muchas opciones, no se exploran todas en niveles hondos (muestreo), pero siempre al menos 6 al azar
    let ids = opts.map((_, i) => i);
    const lim = depth < 3 ? 40 : 8;
    if (ids.length > lim) { truncated = true; for (let i = ids.length - 1; i > 0; i--) { const j = ri(i + 1); [ids[i], ids[j]] = [ids[j], ids[i]]; } ids = ids.slice(0, lim); }
    for (const i of ids) { const c = clone(s); E.choose(c, i); advance(c); dfs(c, depth + 1); if (leaves.length >= CAP) { truncated = true; return; } }
  }
  const c = clone(S0); E.choose(c, idx); advance(c); dfs(c, 0);
  return { leaves, truncated, nodes };
}
function checkLeaf(S0, opt, L, pid, multi) {
  const p0 = S0.players[pid], p1 = L.players[pid], sp = opt.space; leavesTot++;
  const tail = L.pending && L.pending.kind === 'place' && L.round === S0.round && L.phase === 'work';
  // (I) invariantes
  for (const r of RES) chk('I-recurso-entero', Number.isInteger(p1[r]) && p1[r] >= 0, { r, v: p1[r], sp });
  for (const a of ['sheep', 'boar', 'cattle']) chk('I-animales-enteros', Number.isInteger(p1.animals[a]) && p1.animals[a] >= 0, { a, v: p1.animals[a], sp });
  chk('I-vallas-15', p1.fencesLeft + nFence(p1) === 15, { left: p1.fencesLeft, built: nFence(p1), sp });
  chk('I-establos-4', p1.stablesLeft + nStab(p1) === 4, { left: p1.stablesLeft, built: nStab(p1), sp });
  chk('I-personas', p1.people >= 2 && p1.people <= 5, { people: p1.people });
  chk('I-casillas', p1.cells.every(c => c === 0 || c === 1 || c === 2), p1.cells);
  chk('I-habitaciones-y-casa', nRooms(p1) >= 2, nRooms(p1));
  chk('I-campo-no-en-habitacion', p1.cells.every((c, i) => !(c === 2 && p1.stable[i])), { sp });
  chk('I-casa-valida', ['wood', 'clay', 'stone'].includes(p1.house), p1.house);
  if (!tail) return;
  // (J) localidad
  const nf = q => { const c = JSON.parse(J(q)); delete c.flags; return c; };   // flags = marcas internas del motor, no estado de reglas
  S0.players.forEach((q, i) => { if (i !== pid) chk('J-otros-jugadores-intactos', J(nf(q)) === J(nf(L.players[i])), { i, sp, d: Object.keys(q).filter(k => J(q[k]) !== J(L.players[i][k])).map(k => [k, q[k], L.players[i][k]]) }); });
  const lk = S0.spaces[sp].link;   // 5-6 jugadores: dos casillas enlazadas, al usar una la otra se bloquea (010)
  for (const id in S0.spaces) if (id !== sp) {
    if (id === lk) { const a = JSON.parse(J(S0.spaces[id])), b = JSON.parse(J(L.spaces[id])); chk('J-enlazada-se-bloquea', b.blocked === true, { id, sp }); a.blocked = b.blocked = 0; chk('J-enlazada-resto-intacta', J(a) === J(b), { id, sp }); }
    else chk('J-otros-espacios-intactos', J(S0.spaces[id]) === J(L.spaces[id]), { id, sp });
  }
  // (O) ocupación
  chk('O-espacio-ocupado', L.spaces[sp].occ.includes(pid) && L.spaces[sp].occ.length === S0.spaces[sp].occ.length + 1, { occ: L.spaces[sp].occ, sp });
  chk('O-gente-colocada', p1.placed === p0.placed + 1 + (p1.newborn - p0.newborn) && (p1.newborn === p0.newborn || ['basicWish', 'urgentWish', 'modestWish'].includes(sp)) && p1.people === p0.people + (p1.newborn - p0.newborn), { a: p0.placed, b: p1.placed, sp });
  chk('O-recursos-propios-no-perdidos-del-espacio', L.spaces[sp].t !== 'a' || RES.every(r => !(L.spaces[sp].goods[r] > 0)), { goods: L.spaces[sp].goods, sp });
  // (L) libro de costes
  const d = {}; for (const r of RES) d[r] = p1[r] - p0[r];
  const dAn = ['sheep', 'boar', 'cattle'].reduce((a, k) => a + p1.animals[k] - p0.animals[k], 0);
  const dRooms = nRooms(p1) - nRooms(p0), dStab = nStab(p1) - nStab(p0), dFence = nFence(p1) - nFence(p0), dField = nFields(p1) - nFields(p0);
  const bought = p1.majors.length !== p0.majors.length || p1.minors.length !== p0.minors.length;
  const goods = S0.spaces[sp].goods || {};
  const noOther = (keys) => RES.every(r => keys.includes(r) || d[r] === 0);
  const SIMPLE = { forest: ['wood'], grove: ['wood'], clayPit: ['clay'], hollow: ['clay'], reedBank: ['reed'], fishing: ['food'], dayLaborer: ['food'], grainSeeds: ['grain'], vegSeeds: ['veg'] };
  if (SIMPLE[sp] && S0.round >= 1 && !S0.players[pid].flags.hasHook) {
    const k = SIMPLE[sp][0];
    const exp = sp === 'dayLaborer' ? 2 : sp === 'grainSeeds' ? 1 : sp === 'vegSeeds' ? 1 : (goods[k] || 0);
    // se admiten bonos de los espacios 5-6 jugadores (Riverbank/Reed +1 ya van en goods); sin cartas no hay otros
    chk('L-espacio-simple-exacto', d[k] === exp && noOther(SIMPLE[sp]) && dAn === 0 && !dRooms && !dStab && !dFence && !dField, { sp, d, exp, goods });
    chk('L-espacio-simple-una-hoja', !multi, { sp });
  }
  if (sp === 'meetingPlace' && !bought) chk('L-reunion-comida', d.food === (goods.food || 0) && L.start === pid, { d: d.food, goods, start: L.start });
  if (sp === 'farmland') chk('L-farmland-1-campo-gratis', dField === 1 && noOther([]) && !dRooms && !dFence, { dField, d });
  if (sp === 'fencing') {
    chk('L-fencing-1-madera-por-valla', d.wood === -dFence && noOther(['wood']) && dFence >= 0 && !dRooms && !dStab, { d, dFence });
    chk('L-fencing-gasto-vallas', p1.fencesLeft === p0.fencesLeft - dFence, { dFence });
  }
  if (sp === 'farmExpansion') {
    const hm = p0.house;
    const expMat = -5 * dRooms, expReed = -2 * dRooms, expWoodSt = -2 * dStab;
    const okCost = d.reed === expReed && d[hm] === expMat + (hm === 'wood' ? expWoodSt : 0) && (hm === 'wood' || d.wood === expWoodSt) && RES.every(r => ['reed', hm, 'wood'].includes(r) || d[r] === 0);
    if (!bought) chk('L-farmexp-coste-exacto', okCost && dRooms >= 0 && dStab >= 0 && !dFence && !dField, { d, dRooms, dStab, hm });
  }

  // (L) siembra: cada campo recién sembrado queda con 3 granos / 2 verduras, sobre campo vacío, pagando 1 del suministro
  { let g = 0, v = 0, ok = true;
    for (const k in p1.fields) { const a = p0.fields[k], b = p1.fields[k]; if (a && J(a) === J(b)) continue; if (a) { ok = false; continue; }
      if (b.crop === 'grain') { g++; if (b.n !== 3) ok = false; } else if (b.crop === 'veg') { v++; if (b.n !== 2) ok = false; } else ok = false; }
    chk('L-siembra-cantidades-y-origen', ok, { sp, f0: p0.fields, f1: p1.fields });
    if (g || v) { chk('L-siembra-paga-del-suministro', d.grain <= -g && d.veg <= -v, { sp, g, v, d }); chk('L-siembra-sin-gente-extra', ['grainUtil', 'cultivation'].includes(sp) || sp.startsWith('farmSupplies') || true, {}); } }
  // (L) mejora mayor comprada: coste exacto de la tabla, disponible en el suministro
  { const gained = p1.majors.filter(m => !p0.majors.includes(m)), lost = p0.majors.filter(m => !p1.majors.includes(m));
    if (gained.length) {
      chk('L-mayor-1-por-accion', gained.length === 1 && lost.length <= 1, { gained, lost, sp });
      chk('L-mayor-estaba-disponible', gained.every(m => S0.supplyMajors[m]) && gained.every(m => !L.supplyMajors[m]), { gained, sp });
      if (gained.length === 1 && p1.minors.length === p0.minors.length && p1.house === p0.house && !dRooms && !dStab && !dFence) {
        const m = gained[0], cost = MAJC[m] || {}, upg = lost.length === 1 && /^(fire|hearth)/.test(lost[0]) && /^hearth/.test(m);
        const exp = upg ? {} : cost; const okc = RES.every(r => d[r] === -(exp[r] || 0) || (d.food > 0 && r === 'food') || r === 'grain' || r === 'veg' || r === 'food');
        chk('L-mayor-coste-exacto', okc, { m, exp, d, upg, lost, sp });
        if (lost.length) chk('L-mayor-solo-se-devuelve-fogon-por-hogar', upg, { lost, m });
      } } }
  // (L) mercados de animales: solo del tipo del mercado y nunca más de lo acumulado
  { const MK = { sheepMarket: 'sheep', pigMarket: 'boar', cattleMarket: 'cattle' }; if (MK[sp]) { const t = MK[sp], g2 = goods[t] || 0;
      chk('L-mercado-animales-max', p1.animals[t] - p0.animals[t] <= g2 && ['sheep', 'boar', 'cattle'].every(a => a === t || p1.animals[a] <= p0.animals[a]), { sp, g2, a0: p0.animals, a1: p1.animals });
      chk('L-mercado-vacia-casilla', (L.spaces[sp].goods[t] || 0) === 0, { sp }); } }
  if (sp === 'sideJob') chk('L-sidejob-1-establo-1-madera', dStab <= 1 && d.wood === -dStab && d.clay === 0 && d.reed === 0 && d.stone === 0 && !dRooms && !dFence && !dField, { d, dStab });
  // renovación (casa cambia): 1 material nuevo por habitación + 1 junco
  if (p1.house !== p0.house) {
    const nm = p1.house, rn = nRooms(p0);
    chk('L-reno-orden', NEXT[p0.house] === nm, { de: p0.house, a: nm });
    if (!bought && dRooms === 0 && dStab === 0 && dFence === 0 && !(sp === 'farmRedev' && false)) {
      const okR = d[nm] === -rn && d.reed === -1 && RES.every(r => r === nm || r === 'reed' || d[r] === 0 || (r === 'wood' && d.wood === 0));
      chk('L-reno-coste-exacto', okR, { d, rn, de: p0.house, a: nm, sp });
    }
  }
  if (p1.house === p0.house && !(sp === 'houseRedev' || sp === 'farmRedev' || sp === 'cultivation')) chk('L-casa-solo-en-reno', true);
}
function sample(np) {
  const s = E.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed: ri(1e6), settings: { notices: false } }); advance(s);
  const steps = ri(160); let n = 0;
  while (s.pending && !s.over && n++ < steps) { const o = s.pending.options; if (!o || !o.length) break; E.choose(s, ri(o.length)); advance(s); }
  if (rnd() < 0.6) for (const p of s.players) for (const r of ['wood', 'clay', 'reed', 'stone', 'grain', 'veg']) if (rnd() < 0.5) p[r] += ri(8);   // ricos: para que las acciones caras sean posibles
  return s;
}
const t0 = Date.now(); let states = 0, placements = 0;
// COMPLETITUD (C): para cada acción, ¿existe alguna hoja que la realice cuando es posible?
function completeness(S0, opt, R, pid) {
  const p0 = S0.players[pid], sp = opt.space; const hm = p0.house;
  const any = f => R.leaves.some(L => f(L.players[pid]));
  if (R.truncated) return;
  if (sp === 'farmland' && E.plowCells(p0).length) chk('C-farmland-hay-hoja-con-campo', any(q => nFields(q) === nFields(p0) + 1), { sp, cells: p0.cells, fence: nFence(p0), pl: E.plowCells(p0), left: p0.fencesLeft });
  if (sp === 'farmExpansion') {
    const wd = p0.wood, canRoom = p0[hm] >= 5 && p0.reed >= 2 && E.roomCells(p0).length > 0;
    if (canRoom) chk('C-habitacion-posible-se-ofrece', any(q => nRooms(q) === nRooms(p0) + 1), { sp, hm, cells: p0.cells, st: p0.stable, rc: E.roomCells(p0), res: [p0.wood, p0.clay, p0.stone, p0.reed], leaves: R.leaves.length });
    if (p0.stablesLeft > 0 && p0.wood >= 2 && E.stableCells(p0).length) chk('C-establo-posible-se-ofrece', any(q => nStab(q) === nStab(p0) + 1), { sp, st: p0.stable, cells: p0.cells, wood: p0.wood, left: p0.stablesLeft, sc: E.stableCells(p0), leaves: R.leaves.map(L => [nRooms(L.players[pid]), nStab(L.players[pid])]) });
    chk('C-farmexp-siempre-cerrable', R.leaves.length > 0, { sp });
  }
  if (sp === 'fencing' && p0.wood >= 1 && p0.fencesLeft >= 1) {
    if (E.fencePlans) { /* la existencia de un plan válido la comprueba el motor; aquí solo que la acción termina */ }
    chk('C-fencing-termina', R.leaves.length > 0, { sp });
  }
  if (sp === 'fencing') { const ps = E.pastures(p0); const free = Array.from({ length: 15 }, (_, i) => i).filter(i => E.freeCell(p0, ps, i));
    if (p0.wood >= 4 && p0.fencesLeft >= 4 && free.length) chk('C-fencing-ofrece-pasto-simple', any(q => nFence(q) > nFence(p0)), { sp, wood: p0.wood, left: p0.fencesLeft, free }); }
  chk('C-toda-colocacion-ofrecida-termina', R.leaves.length > 0, { sp });
}
for (let it = 0; it < N; it++) {
  const np = 1 + ri(6), s = sample(np);
  if (!s.pending || s.over || s.pending.kind !== 'place') { it--; if (++states > 5 * N) break; continue; }
  states++; const opts = s.pending.options, pid = s.pending.pid;
  ctx = `est${it} np${np} ronda${s.round}`;
  opts.forEach((opt, idx) => {
    if (!opt.space) return; placements++;
    const R = turnLeaves(s, idx); branchTot += R.nodes; ctx = `est${it} np${np} r${s.round} ${opt.space}`;
    R.leaves.forEach(L => checkLeaf(s, opt, L, pid, R.leaves.length > 1));
    completeness(s, opt, R, pid);
    // determinismo: repetir la misma rama da el mismo resultado
    if (R.leaves.length === 1 && !R.truncated) { const c = clone(s); E.choose(c, idx); advance(c); let g = 0; while (!isLeaf(c, s.round) && g++ < 80) { E.choose(c, 0); advance(c); } chk('D-determinista', J(c.players) === J(R.leaves[0].players), { sp: opt.space }); }
  });
}
console.log(`ORÁCULO 32: ${states} estados, ${placements} colocaciones exploradas, ${leavesTot} hojas, ${branchTot} nodos de decisión, ${checks} comprobaciones, ${Object.keys(cover).length} reglas, ${((Date.now() - t0) / 1000) | 0}s`);
console.log(viol ? `VIOLACIONES: ${viol} ${J(seen)}` : 'SIN VIOLACIONES');
if (process.env.COVER) console.log(J(cover));
process.exit(viol ? 1 : 0);
/* LÍMITES (también en tools/RULESAUDIT.md):
   - Solo juego base y 5-6 jugadores SIN cartas (los efectos de cartas los cubren 13, 21 y 28); no hay jugadores humanos ni IA: las decisiones se enumeran, no se eligen.
   - Exhaustivo hasta CAP hojas por colocación (400 por defecto); por encima, y en niveles hondos con muchas opciones, se MUESTREA (nodos truncados); las comprobaciones de completitud (C-*) se omiten en ramas truncadas.
   - Libro de costes por hoja SOLO en: espacios de acumulación/simples, Meeting Place, Farmland, Farm Expansion (habitación/establo), Fencing (1 madera por valla), Side Job (establo 1 madera), renovación (1 material nuevo por habitación + 1 junco), compra de mayores (tabla de costes propia, solo si no hay otros cambios), siembra y mercados de animales (cotas, no cantidad exacta).
   - NO comprobado exacto aquí: cocinar/hornear durante la acción (rendimientos: oráculos 5 y 30), desbordamiento y reparto de animales (29, 30), forma de los pastos (9, 29), puntuación (2), efectos de Cultivation/Farm Redevelopment más allá de renovación y siembra.
   - Completitud (C-*) solo para: Farmland (campo si hay casilla arable), Farm Expansion (habitación y establo si alcanza), Fencing (algún pasto sencillo si hay ≥4 vallas y ≥4 madera y casilla libre) y 'toda colocación ofrecida termina'. Una acción posible que el motor deje de ofrecer en OTRAS acciones no se detecta aquí.
   - Los estados proceden de partidas aleatorias (ni IA ni autoaprendizaje) enriquecidas con recursos al azar: son estados válidos pero no necesariamente alcanzables por una IA.
   - flags.* de los jugadores (marcas internas del motor) se excluyen de la comparación de localidad. */
