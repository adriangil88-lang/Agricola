'use strict';
/* ORÁCULO 30 — LIBRO DE CONTABILIDAD POR DECISIÓN (caja negra, tablas propias del reglamento).
   Independiente de 1-29: no recalcula la partida; para CADA decisión de partidas aleatorias (juego base, sin cartas, 2-6 jugadores) compara el estado
   antes/después con el cambio de bienes que dice el reglamento, con tablas escritas aquí (no se usa MAJORS ni cooks del motor):
   (A) ACUMULACIÓN: tomar una casilla acumulativa da exactamente sus bienes al jugador y la vacía; la casilla queda ocupada; nadie más cambia.
   (B) INMEDIATAS: Semillas de grano +1 grano, Semillas de hortaliza +1 hortaliza, Jornalero +2 comida.
   (C) CONVERSIONES: grano→1 comida; hortaliza→1 (Fogón 2, Hogar 3); animales solo con Fogón/Hogar (oveja 2, cerdo 2/3, vaca 3/4) y se ofrece lo mismo que se posee;
       Carpintería 1 madera→2, Alfarería 1 arcilla→2, Cestería 1 caña→3; solo si se posee y hay bien. Mendigar: marcadores = comida que falta, comida a 0.
   (D) SEMBRAR: grano −1 y campo con 3 de grano; hortaliza −1 y campo con 2; solo campos vacíos; oferta exacta (campos vacíos × bienes disponibles).
   (E) CONSTRUIR: habitación 5 del material de la casa + 2 caña; establo 2 madera (1 en Trabajo extra); casilla vacía sin ficha; arar: casilla pasa a campo.
   (F) MEJORAS: coste de cada mayor según tabla propia; la ficha pasa al jugador; ascender Fogón→Hogar devuelve el Fogón sin pagar.
   (G) HORNEAR: k granos dan el máximo posible con los hornos poseídos (Fogón 2, Hogar 3, Horno de arcilla 1 grano a 5, Horno de piedra 2 a 4); se ofrecen k=1..máximo.
   (H) COSECHA: fase de campos (cada campo con cosecha −1 y +1 al jugador), alimentación (2 por adulto, 1 por recién nacido), cría (solo tipos con ≥2, +1, solo si cabe; maximal).
   (I) RONDA: al empezar cada ronda cada casilla acumulativa revelada suma su acumulación; la nueva carta de ronda es de la etapa que toca y distinta de las anteriores;
       hay cosecha exactamente en las rondas 4,7,9,11,13,14; la partida acaba tras la 14.
   (J) AISLAMIENTO: una decisión no cambia los bienes/animales/personas de otro jugador (salvo cosecha y ronda).
   Uso: node tests/oracle30.js [partidas] [semilla]    MUT=<nombre> para pruebas de mutación */
const fs = require('fs'), path = require('path');
const MUT = process.env.MUT || '';
const E = require(process.env.ENGINE || '../src/engine.js');
const N = +process.argv[2] || 60; let x0 = (+process.argv[3] || 30000) >>> 0;
const rnd = () => { x0 |= 0; x0 = x0 + 0x6D2B79F5 | 0; let z = Math.imul(x0 ^ x0 >>> 15, 1 | x0); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
const ri = n => Math.floor(rnd() * n);
const J = JSON.stringify; let checks = 0, viol = 0, ctx = ''; const seen = {}, cover = {};
function chk(rule, ok, info) { checks++; cover[rule] = (cover[rule] || 0) + 1; if (!ok) { viol++; seen[rule] = (seen[rule] || 0) + 1; if (seen[rule] <= 3) console.log('VIOLACIÓN', rule, ctx, typeof info === 'string' ? info : J(info)); } }
const GOODS = ['wood', 'clay', 'reed', 'stone', 'grain', 'veg', 'food'], ANI = ['sheep', 'boar', 'cattle'];
// ---- tablas del reglamento (propias)
const MAJ = { fire1: { cost: { clay: 2 } }, fire2: { cost: { clay: 3 } }, fire3: { cost: { clay: 4 } }, hearth1: { cost: { clay: 4 } }, hearth2: { cost: { clay: 5 } }, hearth3: { cost: { clay: 6 } },
  well1: { cost: { wood: 1, stone: 3 } }, well2: { cost: { clay: 1, stone: 3 } }, clayoven: { cost: { clay: 3, stone: 1 } }, clayoven2: { cost: { clay: 4, stone: 1 } },
  stoneoven: { cost: { clay: 1, stone: 3 } }, stoneoven2: { cost: { clay: 2, stone: 3 } }, joinery: { cost: { wood: 2, stone: 2 } }, joinery2: { cost: { wood: 2, stone: 3 } },
  pottery: { cost: { clay: 2, stone: 2 } }, pottery2: { cost: { clay: 2, stone: 3 } }, basket: { cost: { reed: 2, stone: 2 } }, basket2: { cost: { reed: 2, stone: 3 } } };
const stem = id => String(id).replace(/[0-9]+$/, '');
const owns = (p, g) => (p.majors || []).some(m => stem(m) === g);
const copies = (p, g) => (p.majors || []).filter(m => stem(m) === g).length;
const FIRE = p => owns(p, 'fire'), HEARTH = p => owns(p, 'hearth');
const cookVal = (p, a) => { const h = HEARTH(p), f = FIRE(p); if (!h && !f) return 0; return { veg: h ? 3 : 2, sheep: 2, boar: h ? 3 : 2, cattle: h ? 4 : 3 }[a]; };
const vegVal = p => HEARTH(p) ? 3 : FIRE(p) ? 2 : 1;
const CRAFT = { joinery: ['wood', 2], pottery: ['clay', 2], basket: ['reed', 3] };
const STAGE_OF_ROUND = r => r <= 4 ? 1 : r <= 7 ? 2 : r <= 9 ? 3 : r <= 11 ? 4 : r <= 13 ? 5 : 6;
const CARD_STAGE = { fencing: 1, grainUtil: 1, sheepMarket: 1, majorImp: 1, westQuarry: 2, houseRedev: 2, basicWish: 2, pigMarket: 3, vegSeeds: 3, eastQuarry: 4, cattleMarket: 4, cultivation: 5, urgentWish: 5, farmRedev: 6 };
const HARV = [4, 7, 9, 11, 13, 14];
const ROOMMAT = { wood: 'wood', clay: 'clay', stone: 'stone' };
const snap = s => ({ round: s.round, players: s.players.map(p => ({ id: p.id, ...Object.fromEntries(GOODS.map(g => [g, p[g]])), animals: { ...p.animals }, people: p.people, newborn: p.newborn, begging: p.begging, majors: p.majors.slice(), cells: p.cells.slice(), stable: p.stable.slice(), fields: JSON.parse(J(p.fields)), house: p.house, fencesLeft: p.fencesLeft, stablesLeft: p.stablesLeft })),
  spaces: JSON.parse(J(s.spaces)) });
// ---- espías de cosecha
let HV = null, LASTBR = null, CUSED = {}; const frH = E.FR.harvest, frB = E.FR.breed, ansB = E.ANS.breed, frF = E.FR.feed; const brSnap = new WeakMap();
const checkField = (s, before) => { // (H) fase de campos
  for (const p of s.players) { const b = before.players[p.id]; let gg = 0, vv = 0;
    for (const k in b.fields) { const f0 = b.fields[k], f1 = p.fields[k]; const exp = f0.n > 0 ? f0.n - 1 : 0; if (f0.n > 0 && f0.crop === 'grain') gg++; if (f0.n > 0 && f0.crop === 'veg') vv++;
      chk('H-campo', exp === 0 ? (!f1 || f1.n === 0) : (f1 && f1.n === exp && f1.crop === f0.crop), [k, f0, f1]); }
    chk('H-grano', p.grain === b.grain + gg, [p.grain, b.grain, gg]); chk('H-veg', p.veg === b.veg + vv, [p.veg, b.veg, vv]); } };
E.FR.harvest = function (s, f) {
  if (f.step === 0) { HV = { round: s.round, before: snap(s) }; (E.__hv = E.__hv || []).push(s.round); }
  const r = frH.call(this, s, f);
  if (HV && f.step === 1 && !HV.field) { HV.field = 1; checkField(s, HV.before); }
  return r; };
E.FR.feed = function (s, f) { // (H) necesidad = 2 por adulto, 1 por recién nacido
  if (!f.__seen) { f.__seen = 1; const p = s.players[f.pid]; chk('H-need', f.need === (p.people - p.newborn) * 2 + p.newborn || s.np === 1, [f.need, p.people, p.newborn]); }
  return frF.call(this, s, f); };
E.FR.breed = function (s, f) {
  const p = s.players[f.pid]; if (!brSnap.has(f)) brSnap.set(f, { ...p.animals });
  const r = frB.call(this, s, f); const top = s.stack[s.stack.length - 1];
  if (top !== f && !(s.pending && s.pending.kind === 'breed' && s.pending.pid === f.pid)) breedCheck(s, p, f); return r; };
E.ANS.breed = function (s, f, o) { const r = ansB.call(this, s, f, o); breedCheck(s, s.players[f.pid], f); return r; };
function breedCheck(s, p, f) { const b = brSnap.get(f); if (!b) return; brSnap.delete(f); const grown = ANI.filter(a => p.animals[a] === b[a] + 1), same = ANI.filter(a => p.animals[a] === b[a]); LASTBR = LASTBR || {}; LASTBR[p.id] = grown;
  chk('H-cria-delta', grown.length + same.length === 3, [b, p.animals]);
  chk('H-cria-solo>=2', grown.every(a => b[a] >= 2), [b, p.animals]);
  chk('H-cria-cabe', E.canHold(s, p, p.animals), p.animals);
  const wasHold = E.canHold(s, p, b); if (wasHold) { // maximalidad: ningún tipo con >=2 que no creció podría crecer a la vez
    for (const a of ANI) if (b[a] >= 2 && p.animals[a] === b[a]) { const t = { ...p.animals }; t[a]++; chk('H-cria-maximal', !E.canHold(s, p, t), [b, p.animals, a]); } } }
// ---- política de decisión
const END = /^(done|none|skip|beg)$/;
function pick(pend) { const o = pend.options; const good = o.map((x, i) => i).filter(i => !END.test(String(o[i].id))); if (good.length && rnd() < 0.8) return good[ri(good.length)]; return ri(o.length); }
const slotsOf = p => { const r = []; for (let i = 0; i < copies(p, 'clayoven'); i++) r.push(5); const so = copies(p, 'stoneoven'); if (so === 1) r.push(4, 4); if (so >= 2) r.push(5, 5, 5, 5); return r.sort((x, y) => y - x); };
const hRate = p => HEARTH(p) ? 3 : FIRE(p) ? 2 : 0;
const bestBake = (p, k) => { const sl = slotsOf(p), h = hRate(p); let tot = 0; for (let i = 0; i < k; i++) { if (sl.length && sl[0] >= h) tot += sl.shift(); else if (h) tot += h; else return null; } return tot; };
const bakeCap = p => hRate(p) ? Infinity : slotsOf(p).length;
function delta(a, b) { const d = {}; for (const g of GOODS) { const v = a[g] - b[g]; if (v) d[g] = v; } return d; }
const feedAdj = (P0, need, gain) => { const f = P0.food + gain; return f >= need ? -need + gain : gain; };
function payOK(P0, P1, n, gain) { const f = P0.food + gain; if (f >= n) return P1.food === f - n; if (P1.food === f) return true; return P1.food === 0 && P1.grain === 0 && P1.veg === 0 && ANI.every(a => P1.animals[a] === 0 || cookVal(P1, a) === 0); }
function feedOK(P0, P1, need, gain) { const f = P0.food + gain; if (f >= need) return P1.food === f - need && P1.begging === P0.begging;
  if (P1.food === f && P1.begging === P0.begging) return true;   // aún quedan conversiones
  const nothing = P1.grain === 0 && P1.veg === 0 && ANI.every(a => P1.animals[a] === 0 || cookVal(P1, a) === 0) && !P1.majors.some(mj => CRAFT[stem(mj)] && !((CUSED[P1.id] || {})[mj]) && P1[CRAFT[stem(mj)][0]] > 0);
  return nothing && P1.food === 0 && P1.begging === P0.begging + (need - f); }   // sin nada más que convertir: mendiga automáticamente
function same(d, e) { for (const g of GOODS) if ((d[g] || 0) !== (e[g] || 0)) return false; return true; }
function game(np, seed) {
  const s = E.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'p' + i })), seed, settings: { notices: false } }); E.run(s);
  const WELLB = {}; CUSED = {}; const revealedBefore = new Set(); let lastPlace = null, hvN = 0, n = 0, sowChain = false; E.__hv = [];
  const roundsSeen = [];
  const revSet = sp => Object.values(sp).filter(x => x.revealed === true).map(x => x.id);
  while (s.pending && n++ < 6000) {
    const inHB = s.stack.some(f => f.t === 'harvest'); const topB = s.stack[s.stack.length - 1]; const payN = topB && topB.t === 'payFood' ? topB.n : null; LASTBR = null; const pend = s.pending, kind = pend.kind, c = pend.pid, i = pick(pend), o = pend.options[i]; const B = snap(s), P0 = B.players[c]; B.inH = inHB;
    // ofertas (soundness / completeness)
    if (kind === 'feed' || kind === 'convert' || kind === 'place') {
      for (const x of pend.options) { const id = String(x.id); let m;
        if ((m = /^cv:(sheep|boar|cattle)$/.exec(id))) chk('C-oferta-animal', P0.animals[m[1]] > 0 && cookVal(P0, m[1]) > 0, [id, P0.animals, P0.majors]);
        if (id === 'cv:grain') chk('C-oferta-grano', P0.grain > 0, id); if (id === 'cv:veg') chk('C-oferta-veg', P0.veg > 0, id);
        if ((m = /^cv:craft:([a-z]+)\d*$/.exec(id))) chk('C-oferta-craft', owns(P0, m[1]) && P0[CRAFT[m[1]][0]] > 0, [id, P0.majors]); }
      if (kind === 'feed') { const ids = pend.options.map(x => String(x.id)); chk('C-completo-grano', (P0.grain > 0) === ids.includes('cv:grain'), [ids, P0.grain]); chk('C-completo-veg', (P0.veg > 0) === ids.includes('cv:veg'), [ids, P0.veg]);
        for (const a of ANI) chk('C-completo-' + a, (P0.animals[a] > 0 && cookVal(P0, a) > 0) === ids.includes('cv:' + a), [ids, P0.animals, P0.majors]); }
    }
    if (kind === 'overflow') { const ids = pend.options.map(x => String(x.id)).sort(); const exp = []; for (const a of ANI) if (P0.animals[a] > 0) { exp.push('release:' + a); if (cookVal(P0, a) > 0) exp.push('cook:' + a); } exp.sort(); chk('C-desborde-oferta', J(ids) === J(exp), [ids, exp, P0.majors]); }
    if (kind === 'breed') chk('H-cria-sin-conversiones', pend.options.every(x => /^breed:/.test(String(x.id))), pend.options.map(x => x.id));
    if (kind === 'sow') chk('D-hecho-tras-sembrar', !sowChain || pend.options.some(x => x.id === 'done'), pend.options.map(x => x.id));
    sowChain = kind === 'sow' && /@/.test(String(o.id));
    if (kind === 'sow') { const want = new Set(); const empty = []; P0.cells.forEach((v, k) => { if (v === 2 && !(P0.fields[k] && P0.fields[k].n > 0)) empty.push(k); });
      for (const k of empty) { if (P0.grain > 0) want.add('grain@' + k); if (P0.veg > 0) want.add('veg@' + k); }
      const got = new Set(pend.options.map(x => String(x.id)).filter(x => x !== 'done')); chk('D-oferta', J([...want].sort()) === J([...got].sort()), [[...want], [...got]]); }
    if (kind === 'bake') { const ks = pend.options.map(x => String(x.id)).filter(x => /^k/.test(x)).map(x => +x.slice(1)).sort((a, b) => a - b); const mx = Math.min(P0.grain, bakeCap(P0)); chk('G-oferta', J(ks) === J(Array.from({ length: mx }, (_, k) => k + 1)), [ks, mx, P0.majors, P0.grain]); }
    const wasPlace = kind === 'place' && o.space ? o.space : null; const prevSpaces = B.spaces;
    E.choose(s, i); const A = snap(s), P1 = A.players[c];
    { let mm; if (kind === 'improve' && (mm = /^major:(well\d)$/.exec(String(o.id)))) (WELLB[c] = WELLB[c] || []).push(B.round);
      if (A.round !== B.round) { const wb = (WELLB[c] || []).filter(b => A.round > b && A.round <= b + 5).length; P1.food -= wb; P1.__wb = wb; }
      let cm; if (kind === 'feed' && (cm = /^cv:craft:([a-z0-9]+)$/.exec(String(o.id)))) { (CUSED[c] = CUSED[c] || {})[cm[1]] = 1; }
      if (hvN !== E.__hv.length) CUSED = {}; } const hv = E.__hv.length > hvN; hvN = E.__hv.length;
    ctx = `np${np} seed${seed} r${B.round} p${c} ${kind}:${o.id}`; const d = delta(P1, P0);
    // (J) aislamiento
    const inH = s0 => s0.some(f => f.t === 'harvest');
    if (!hv && A.round === B.round && !B.inH && kind !== 'breed') for (const q of A.players) if (q.id !== c) { const b = B.players[q.id]; chk('J-aislamiento', same(delta(q, b), {}) && J(q.animals) === J(b.animals) && q.people === b.people, [q.id, delta(q, b)]); }
    if (!hv) {
      const id = String(o.id); let m;
      if (kind === 'place' && o.space) {
        const sp = prevSpaces[o.space]; lastPlace = o.space;
        if (sp.t === 'a') { const expect = { ...(sp.goods || {}) }; if (o.space === 'riverbank') expect.reed = (expect.reed || 0) + 1;   /* 010: «Additionally, you get 1 reed from the general supply» */ const ex = {}; for (const g of GOODS) if (expect[g]) ex[g] = expect[g];
          const dn = {}; for (const g of GOODS) if (d[g]) dn[g] = d[g]; // animales aparte
          chk('A-acumulacion', A.round !== B.round || same(d, ex) || o.space === 'meetingPlace' || ANI.some(a => expect[a]), [o.space, d, expect]);
          if (A.round === B.round) { chk('A-vacia', !(A.spaces[o.space].goods && Object.values(A.spaces[o.space].goods).some(v => v)), A.spaces[o.space].goods); chk('A-ocupada', A.spaces[o.space].occ.length === prevSpaces[o.space].occ.length + 1, A.spaces[o.space].occ); } }
        if (o.space === 'grainSeeds') chk('B-semillas', same(d, { grain: 1 }), d); if (o.space === 'vegSeeds') chk('B-hortaliza', same(d, { veg: 1 }), d); if (o.space === 'dayLaborer') chk('B-jornalero', same(d, { food: 2 }), d);
      } else if ((m = /^cv:(grain|veg|sheep|boar|cattle)$/.exec(id)) && (kind === 'feed' || kind === 'convert' || kind === 'place')) { const g = m[1];
        const gain = g === 'grain' ? 1 : g === 'veg' ? vegVal(P0) : cookVal(P0, g); const dg = { [g === 'grain' || g === 'veg' ? g : 'food']: g === 'grain' || g === 'veg' ? -1 : 0 };
        const dd = { ...d }; delete dd.food; chk('C-' + g, same(dd, g === 'grain' || g === 'veg' ? { [g]: -1 } : {}) && (g === 'grain' || g === 'veg' || [-1, payN != null ? 0 : -1].includes(P1.animals[g] - ((LASTBR && LASTBR[c] || []).includes(g) ? 1 : 0) - P0.animals[g])) &&
          (kind === 'feed' ? feedOK(P0, P1, pend.need, gain) : payN != null ? payOK(P0, P1, payN, gain) : (d.food || 0) === gain), [g, d, P0.food, pend.need, P1.food, P1.begging - P0.begging, P0.majors]); }
      else if ((m = /^cv:craft:([a-z]+)\d*$/.exec(id))) { const [r, f] = CRAFT[m[1]]; const dd = { ...d }; delete dd.food; chk('C-craft', same(dd, { [r]: -1 }) && (kind === 'feed' ? feedOK(P0, P1, pend.need, f) : payN != null ? payOK(P0, P1, payN, f) : (d.food || 0) === f), [d, P0.food, pend.need]); }
      else if (kind === 'feed' && id === 'beg') chk('C-mendigar', P1.food === 0 && P1.begging === P0.begging + (pend.need - P0.food) && same(d, { food: -P0.food }), [d, pend.need, P0.food, P1.begging]);
      else if (kind === 'overflow') { const a = id.split(':')[1]; chk('C-desborde', P1.animals[a] === P0.animals[a] - 1 && (id.startsWith('cook') ? same(d, { food: cookVal(P0, a) }) : same(d, {})), [id, d]); }
      else if (kind === 'sow') { if ((m = /^(grain|veg)@(\d+)$/.exec(id))) { const k = m[2], cr = m[1]; chk('D-sembrar', same(d, { [cr]: -1 }) && P1.fields[k] && P1.fields[k].crop === cr && P1.fields[k].n === (cr === 'grain' ? 3 : 2), [d, P1.fields[k]]); } }
      else if (kind === 'plow' && (m = /^cell:(\d+)$/.exec(id))) chk('E-arar', P1.cells[+m[1]] === 2 && P0.cells[+m[1]] === 0 && P1.cells.filter(v => v === 2).length === P0.cells.filter(v => v === 2).length + 1, [m[1], P0.cells[+m[1]]]);
      else if (kind === 'build' || kind === 'stable1') {
        if ((m = /^room:(\d+)$/.exec(id))) chk('E-habitacion', P0.cells[+m[1]] === 0 && P1.cells[+m[1]] === 1 && same(d, { [ROOMMAT[P0.house]]: -5, reed: -2 }), [d, P0.house]);
        if ((m = /^stable:(\d+)$/.exec(id)) || (m = /^cell:(\d+)$/.exec(id))) { const k = +m[1]; chk('E-establo', P0.stable[k] === 0 && P1.stable[k] === 1 && P0.cells[k] === 0 && (same(d, { wood: -2 }) || (lastPlace === 'sideJob' && same(d, { wood: -1 }))) && P1.stablesLeft === P0.stablesLeft - 1, [d, lastPlace]); } }
      else if (kind === 'improve' && (m = /^major:([a-z0-9]+)$/.exec(id))) { const t = MAJ[m[1]] || MAJ[stem(m[1])]; chk('F-mayor', !!t && same(d, Object.fromEntries(Object.entries(t.cost).map(([g, v]) => [g, -v]))) && P1.majors.includes(m[1]) && !P0.majors.includes(m[1]), [m[1], d]); }
      else if (kind === 'improve' && (m = /^upg:([a-z0-9]+):([a-z0-9]+)$/.exec(id))) chk('F-ascenso', same(d, {}) && !P1.majors.includes(m[1]) && P1.majors.includes(m[2]) && stem(m[1]) === 'fire' && stem(m[2]) === 'hearth', [id, P1.majors]);
      else if (kind === 'bake' && (m = /^k(\d+)$/.exec(id))) { const k = +m[1]; const exp = bestBake(P0, k); chk('G-hornear', exp !== null && same(d, { grain: -k, food: exp }), [k, d, exp, P0.majors]); }
    }
    // (I) transición de ronda
    if (A.round !== B.round) { roundsSeen.push(A.round); const rev = revSet(A.spaces); const newCards = rev.filter(x => !revSet(B.spaces).includes(x));
      if (A.round <= 14 && !s.over) { chk('I-una-carta', newCards.length === 1 && rev.length === A.round, [newCards, rev.length, A.round]); if (newCards.length === 1) chk('I-etapa', CARD_STAGE[newCards[0]] === STAGE_OF_ROUND(A.round), [newCards[0], A.round]);
        for (const id in A.spaces) { const sp = A.spaces[id]; if (sp.t !== 'a' || sp.revealed === false) continue; const was = B.spaces[id]; const wasRev = was.revealed !== false; let prev = wasRev ? { ...(was.goods || {}) } : {};
          if (wasPlace === id) prev = {}; const exp = { ...prev }; for (const g in sp.acc) exp[g] = (exp[g] || 0) + sp.acc[g]; const got = sp.goods || {};
          const keys = new Set([...Object.keys(exp), ...Object.keys(got)]); let ok = true; for (const g of keys) if ((exp[g] || 0) !== (got[g] || 0)) ok = false; chk('I-acumula', ok, [id, prev, sp.acc, got]); } } }
  }
  chk('I-fin', s.over && n < 6000, [s.over, n, s.round]);
  chk('I-cosechas', J(E.__hv) === J(HARV), E.__hv);
  chk('I-rondas', J(roundsSeen.filter(r => r <= 14)) === J(Array.from({ length: 13 }, (_, k) => k + 2)), roundsSeen);
}
// ---- mutaciones: se parchea el motor en un módulo temporal
if (MUT) { const src = fs.readFileSync(path.resolve(__dirname, '../src/engine.js'), 'utf8'); const M = {
  veg: ["if (o.id === 'cattle')", null], };
  /* las mutaciones reales se hacen con MUT=<cat> sobre una copia: ver tests/oracle30_mut.js */ }
for (let g = 0; g < N; g++) { const np = 2 + g % 5; game(np, 30000 + g * 7 + 1); }
for (let g = 0; g < Math.max(2, N >> 3); g++) game(1, 31000 + g);
const rules = Object.keys(cover).sort();
console.log(J({ partidas: N, comprobaciones: checks, reglas: rules.length, cobertura: cover }));
console.log(viol ? 'VIOLACIONES: ' + viol + ' ' + J(seen) : 'SIN VIOLACIONES');
process.exit(viol ? 1 : 0);
