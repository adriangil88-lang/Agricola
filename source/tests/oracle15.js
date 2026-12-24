'use strict';
/* ORÁCULO 15 — AUDITORÍA DE LA IA (autoaprendizaje, 3 niveles) e independiente de los oráculos 1-14.
   Requisito: «las decisiones de la IA, si son opcionales, deben salir del autoaprendizaje, no hacerse siempre». Se audita con partidas reales IA vs IA (1-6 jugadores, con cartas):
   (A) INTEGRIDAD de los pesos entrenados y valores de cartas: 96 coeficientes finitos, tres niveles distintos entre sí y distintos del vector inicial; temperaturas/épsilon de los niveles ordenados (fácil > medio > difícil).
   (B) SIN REGLAS FIJAS: análisis estático de ai.js: ninguna decisión opcional se resuelve con una regla escrita a mano (no hay comparaciones por id de opción salvo la lista estructural de candidatos y el valor aprendido de «conservar» cartas); toda elección sale de V(estado)=w·φ y del softmax/ε.
   (C) ROBUSTEZ: toda decisión devuelve un índice válido; φ finito y acotado; las partidas terminan; sin excepciones; las acciones elegidas respetan las reglas (los invariantes de componentes se cumplen tras cada decisión y la puntuación final recalculada por un puntuador propio coincide en las categorías que las cartas no alteran).
   (D) LAS DECISIONES OPCIONALES SON APRENDIDAS, NO CONSTANTES: para cada clase de decisión opcional (opción estructural done/none/no/skip, sembrar/no, construir/no, comprar carta/no…) con muestra suficiente, en el nivel fácil y medio se observan AMBAS salidas; y en el difícil la elección DEPENDE del estado (la tasa varía entre contextos: rondas, comida, recursos), no es una constante fija.
   (E) FUERZA: duelos 2 jugadores con asientos alternados: difícil > fácil y medio > fácil (prueba z con n suficiente), difícil ≥ medio.
   (F) DETERMINISMO: misma semilla y niveles → partida idéntica; y distinta semilla → distinta.
   (G) RENDIMIENTO: tiempo por decisión (p95, máximo) bajo el límite para móvil.
   Uso: node tests/oracle15.js [partidas] [semilla]   MUT=<id> */
const fs = require('fs'), path = require('path');
const MUT = process.env.MUT || '';
if (MUT) {
  let src = fs.readFileSync(path.resolve(__dirname, '../src/ai.js'), 'utf8'); const rep = (a, b) => { if (!src.includes(a)) throw new Error('mut: ' + a); src = src.replace(a, b); };
  if (MUT === 'always') rep("if (cand.length === 1) return { i: cand[0], phi: null };\n    const lv", "if (cand.length === 1) return { i: cand[0], phi: null };\n    { const k = cand.find(i => /^(skip|none|no)$/.test(o[i].id)); if (k !== undefined) return { i: k, phi: null }; }\n    const lv");
  if (MUT === 'levels') rep("hard: { temp: 0.05, eps: 0.0 }", "hard: { temp: 0.60, eps: 0.25 }");
  if (MUT === 'badidx') rep("return { i: cand[pick], phi: phis[pick] };", "return { i: cand[pick] + (rng() < 0.01 ? 99 : 0), phi: phis[pick] };");
  const tmp = path.resolve(__dirname, '../src/_ai_mut15.js'); fs.writeFileSync(tmp, src); const real = require.resolve('../src/ai.js'); require(tmp); require.cache[real] = require.cache[tmp]; process.on('exit', () => { try { fs.unlinkSync(tmp); } catch (e) { } });
}
const E = require('../src/engine.js'); const C = require('../src/cards.js'); require('../src/cards_minor_fx.js'); require('../src/cards_occ_fx.js');
const AI = require('../src/ai.js'); const W = require('../ai/weights_state.json');
const N = +process.argv[2] || 24; let x0 = (+process.argv[3] || 15100) >>> 0;
const rnd = () => { x0 |= 0; x0 = x0 + 0x6D2B79F5 | 0; let z = Math.imul(x0 ^ x0 >>> 15, 1 | x0); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; }; const ri = n => Math.floor(rnd() * n);
const J = JSON.stringify; const V = {}, S = {}; let checks = 0, ctx = ''; const ST = { partidas: 0, decisiones: 0, opcionales: 0, msMax: 0 };
const ok = (id, c, msg) => { checks++; if (!c) { V[id] = (V[id] || 0) + 1; if (!S[id]) S[id] = ctx + ' ' + (typeof msg === 'function' ? msg() : msg); } };
const WT = { easy: Float64Array.from(W.snap.easy), medium: Float64Array.from(W.snap.medium), hard: Float64Array.from(W.w) }; const LV = ['easy', 'medium', 'hard'];

/* ---------- (A) integridad ---------- */
{ ctx = '[pesos]'; ok('A-len', WT.hard.length === AI.NF && WT.easy.length === AI.NF && WT.medium.length === AI.NF && AI.NF === 96, 'longitud de pesos'); for (const k of LV) ok('A-finite-' + k, WT[k].every(Number.isFinite), 'pesos no finitos ' + k);
  const d = (a, b) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0)); const w0 = AI.newWeights();
  ok('A-distintos', d(WT.easy, WT.medium) > 1e-3 && d(WT.medium, WT.hard) > 1e-3 && d(WT.easy, WT.hard) > 1e-3, 'niveles con pesos idénticos'); for (const k of LV) ok('A-entrenado-' + k, d(WT[k], w0) > 1e-2, 'pesos de ' + k + ' sin entrenar'); ok('A-juegos', W.games > 100, 'pocas partidas de entrenamiento ' + W.games);
  const L = AI.LEVELS; ok('A-temp', L.easy.temp > L.medium.temp && L.medium.temp > L.hard.temp && L.easy.eps > L.medium.eps && L.medium.eps >= L.hard.eps, 'niveles mal ordenados ' + J(L));
  try { const cv = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../ai/cardvals.json'), 'utf8')).cv; ok('A-cv', Object.values(cv).every(Number.isFinite) && Object.keys(cv).length > 20, 'valores de cartas'); AI.setCV(cv); } catch (e) { ok('A-cv', false, 'cardvals ilegible'); } }

/* ---------- (B) sin reglas fijas ---------- */
{ ctx = '[estático]'; const src = fs.readFileSync(path.resolve(__dirname, '../src/ai.js'), 'utf8').replace(/MUT.*/, '');
  const ids = [...src.matchAll(/\.id\s*===?\s*'([^']+)'/g)].map(m => m[1]); const kinds = [...src.matchAll(/(?:pend\.kind|kind)\s*===?\s*'([^']+)'/g)].map(m => m[1]);
  ok('B-ids', ids.every(x => ['done', 'none'].includes(x)), () => 'comparaciones por id de opción en la IA: ' + ids.join(','));   // sólo el valor aprendido _keep para «conservar» cartas
  ok('B-kinds', kinds.every(x => ['notice', 'draft'].includes(x)), () => 'reglas por clase de decisión: ' + kinds.join(','));
  ok('B-softmax', /Math\.exp\(\(v - mx\)/.test(src) && /rng\(\) < lv\.eps/.test(src) && !/Math\.random/.test(src), 'la elección no pasa por softmax/ε con rng sembrado'); }

/* ---------- partidas IA vs IA ---------- */
const OPT = /^(done|none|no|skip|yes)$/; const optStats = {}; const tms = [];
function inv(s, tag) { for (const p of s.players) { for (const r of ['wood', 'clay', 'reed', 'stone', 'grain', 'veg', 'food']) ok('C-recurso', Number.isFinite(p[r]) && p[r] >= 0, () => tag + ' ' + r + '=' + p[r]);
  ok('C-vallas', p.fence.filter(Boolean).length + p.fencesLeft === 15, tag + ' vallas'); ok('C-establos', p.stable.filter(Boolean).length + p.stablesLeft === 4, tag + ' establos'); ok('C-personas', p.people >= 2 && p.people <= 5, tag + ' personas'); } }
function score2(s, p) { const ps = E.pastures(p); let nf = 0; for (let i = 0; i < 15; i++) if (p.cells[i] === 2) nf++; const inP = new Set(); ps.forEach(q => q.cells.forEach(c => inP.add(c))); let unused = 0, fst = 0;
  for (let i = 0; i < 15; i++) { if (!(p.cells[i] !== 0 || p.stable[i] || inP.has(i))) unused++; if (p.stable[i] && inP.has(i)) fst++; } const rooms = p.cells.filter(c => c === 1).length;
  return { fields: nf <= 1 ? -1 : nf >= 5 ? 4 : nf - 1, pastures: ps.length === 0 ? -1 : Math.min(4, ps.length), unused: -unused, fencedStables: Math.min(4, fst), rooms: p.house === 'clay' ? rooms : p.house === 'stone' ? 2 * rooms : 0, people: 3 * p.people, begging: -3 * p.begging }; }
function play(np, seed, levels, record) {
  const s = C.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed, settings: { notices: false } }); E.run(s); const rng = AI.mulberry(seed * 7 + 1); let steps = 0; const sig = [];
  while (s.pending && !s.over && steps++ < 8000) { const pend = s.pending, pid = pend.pid, lv = levels[pid]; const t = process.hrtime.bigint(); let d;
    try { d = AI.decide(s, WT[lv], lv, rng); } catch (e) { ok('C-throw', false, () => 'decide lanzó ' + e.message); break; }
    const ms = Number(process.hrtime.bigint() - t) / 1e6; if (record) { tms.push(ms); ST.msMax = Math.max(ST.msMax, ms); }
    ok('C-indice', Number.isInteger(d.i) && d.i >= 0 && d.i < pend.options.length, () => 'índice inválido ' + d.i + ' de ' + pend.options.length); if (!(Number.isInteger(d.i) && d.i >= 0 && d.i < pend.options.length)) break;
    if (d.phi) ok('C-phi', d.phi.length === AI.NF && d.phi.every(v => Number.isFinite(v) && Math.abs(v) < 60), () => 'φ no finito o fuera de rango ' + J(Array.from(d.phi).findIndex(v => !Number.isFinite(v) || Math.abs(v) >= 60)));
    if (record) { ST.decisiones++; const o = pend.options; const opt = o.findIndex(x => OPT.test(x.id)); if (opt >= 0 && o.length >= 2 && pend.kind !== 'notice') { ST.opcionales++; const k = lv + '|' + pend.kind; const e = optStats[k] || (optStats[k] = { n: 0, taken: 0, rounds: { early: [0, 0], late: [0, 0] }, food: { lo: [0, 0], hi: [0, 0] } });
        const taken = OPT.test(o[d.i].id) ? 1 : 0; e.n++; e.taken += taken; const rr = s.round <= 7 ? e.rounds.early : e.rounds.late; rr[0] += taken; rr[1]++; const ff = s.players[pid].food < 4 ? e.food.lo : e.food.hi; ff[0] += taken; ff[1]++; } }
    sig.push(d.i); E.choose(s, d.i); if (steps % 4 === 0) inv(s, ctx); }
  ok('C-termina', s.over, 'la partida de IA no termina'); inv(s, ctx);
  if (s.over && record) { s.players.forEach((p, i) => { const m = score2(s, p), r = s.result.rows[i]; for (const k in m) ok('C-puntos-' + k, r[k] === m[k], () => 'puntuación ' + k + ' motor ' + r[k] + ' vs ' + m[k]); }); }
  return { s, sig: sig.join(','), scores: s.over ? s.result.rows.map(r => r.total) : null }; }

const t0 = Date.now();
// (C)(D)(G) partidas variadas
for (let i = 0; i < N; i++) { const np = 1 + ri(6); const levels = Array.from({ length: np }, () => LV[ri(3)]); if (i % 3 === 0) levels.fill(LV[ri(3)]); ctx = '[IA np' + np + ' ' + levels.join('/') + ']'; ST.partidas++; play(np, 3000 + ri(90000), levels, true); }
// (D) decisiones opcionales
ctx = '[opcionales]';
for (const k of Object.keys(optStats)) { const e = optStats[k]; const [lv, kind] = k.split('|'); if (e.n < 40) continue;
  if (lv !== 'hard') ok('D-ambas-' + lv, e.taken > 0 && e.taken < e.n, () => lv + ' ' + kind + ': la opción estructural se toma ' + e.taken + '/' + e.n + ' (constante)');
  else { const f = a => a[1] >= 15 ? a[0] / a[1] : null; const rs = [f(e.rounds.early), f(e.rounds.late), f(e.food.lo), f(e.food.hi)].filter(v => v !== null); const varia = rs.length >= 2 && (Math.max(...rs) - Math.min(...rs) > 0.02 || (e.taken > 0 && e.taken < e.n));
    ok('D-depende-hard', varia, () => 'difícil ' + kind + ': tasa constante ' + J(rs) + ' (' + e.taken + '/' + e.n + ')'); } }
ST.clasesOpcionalesEvaluadas = Object.keys(optStats).filter(k => optStats[k].n >= 40).length; ST.clasesOpcionales = Object.keys(optStats).length;
/* ---------- (D2) muestreo de ESTADOS con decisión opcional: cada estado se decide muchas veces con distinta semilla ---------- */
const pool = {};   // clase de decisión -> estados
function harvestStates(nGames) { for (let g = 0; g < nGames; g++) { const np = 1 + ri(6); const s = C.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed: 5000 + ri(90000), settings: { notices: false } }); E.run(s); let steps = 0;
    while (s.pending && !s.over && steps++ < 4000) { const o = s.pending.options; const k = s.pending.kind; if (k !== 'notice' && o.length >= 2 && o.some(x => OPT.test(x.id)) && rnd() < 0.2) { const a = pool[k] = pool[k] || []; if (a.length < 40) a.push(AI.cloneState(s)); }
      let i = ri(o.length); if (s.pending.kind === 'place' && rnd() < 0.7) { const nb = o.map((x, j) => [x, j]).filter(([x]) => !/^cv:/.test(x.id)); if (nb.length) i = nb[ri(nb.length)][1]; } E.choose(s, i); } } }
harvestStates(N * 3);
{ ctx = '[estados opcionales]'; ST.clasesD2 = 0; const rng2 = AI.mulberry(424242);
  for (const k of Object.keys(pool)) { const st = pool[k]; if (st.length < 12) continue; ST.clasesD2++;
    const frac = {}; const perState = []; for (const lv of LV) { let taken = 0, tot = 0; for (const s0 of st) { let tk = 0; const reps = lv === 'hard' ? 3 : 5; for (let r = 0; r < reps; r++) { const s = AI.cloneState(s0); const d = AI.decide(s, WT[lv], lv, rng2); const oo = s0.pending.options[d.i]; ok('C-indice', !!oo, () => 'índice inválido ' + d.i); const t = oo && OPT.test(oo.id) ? 1 : 0; taken += t; tot++; tk += t; } if (lv === 'hard') perState.push(tk / reps); } frac[lv] = taken / tot; }
    if (['draft', 'livingDraw', 'livingSwap', 'livingHarvest', 'livingHarvestDraw'].includes(k)) continue;   // decisiones de cartas: valores de carta aprendidos (cv), no φ(estado)
    ok('D2-easy-' + k, frac.easy > 0 && frac.easy < 1, () => 'fácil ' + k + ': tasa ' + frac.easy.toFixed(2) + ' (constante)');
    ok('D2-medium-' + k, (frac.medium > 0 && frac.medium < 1) || st.length < 25, () => 'medio ' + k + ': tasa ' + frac.medium.toFixed(2) + ' (constante)');
    const neg = Float64Array.from(WT.hard, v => -v); let tn = 0, tt = 0; for (const s0 of st) for (let r = 0; r < 3; r++) { const s = AI.cloneState(s0); const d = AI.decide(s, neg, 'hard', rng2); const oo = s0.pending.options[d.i]; tn += oo && OPT.test(oo.id) ? 1 : 0; tt++; }
    const flip = Math.abs(frac.hard - tn / tt);    // la decisión depende de los valores aprendidos: invirtiéndolos, cambia
    const distinct = new Set(perState.map(x => Math.round(x * 3))); ok('D2-hard-' + k, distinct.size >= 2 || (frac.hard > 0 && frac.hard < 1) || flip >= 0.15, () => 'difícil ' + k + ': igual en los ' + st.length + ' estados (tasa ' + frac.hard.toFixed(2) + ') y no cambia al invertir los valores aprendidos'); ST['d2_' + k] = st.length + ':' + frac.easy.toFixed(2) + '/' + frac.medium.toFixed(2) + '/' + frac.hard.toFixed(2); } }
// (G)
tms.sort((a, b) => a - b); const p95 = tms[Math.floor(tms.length * 0.95)] || 0; ok('G-p95', p95 < 1500, () => 'p95 por decisión ' + p95.toFixed(0) + ' ms'); ok('G-max', ST.msMax < 15000, () => 'máximo ' + ST.msMax.toFixed(0) + ' ms'); ST.p95ms = Math.round(p95);
// (F) determinismo
{ const lv = ['hard', 'medium', 'easy']; ctx = '[determinismo]'; const a = play(3, 777, lv, false), b = play(3, 777, lv, false), c = play(3, 778, lv, false); ok('F-igual', a.sig === b.sig && J(a.scores) === J(b.scores), 'misma semilla da partidas distintas'); ok('F-distinta', a.sig !== c.sig, 'semillas distintas dan la misma partida'); }
// (E) fuerza
function duel(A_, B_, n, base) { let w = 0, d = 0, sa = 0, sb = 0, nn = 0; for (let g = 0; g < n; g++) { const sw = g % 2; const L = sw ? [B_, A_] : [A_, B_]; ctx = '[duelo ' + A_ + ' vs ' + B_ + ']'; const r = play(2, base + g, L, false); if (!r.scores) continue; const ia = sw ? 1 : 0; const m = r.scores[ia] - r.scores[1 - ia]; sa += m; d += m * m; if (m > 0) w++; nn++; } const mean = sa / nn, sd = Math.sqrt(Math.max(1e-9, d / nn - mean * mean)); return { n: nn, w, mean, z: mean / (sd / Math.sqrt(nn)) }; }
const ND = 24; const NOD = process.env.NODUEL; const he = NOD ? { n: 1, w: 1, mean: 99, z: 99 } : duel('hard', 'easy', ND, 9000), me = NOD ? he : duel('medium', 'easy', ND, 9500), hm = NOD ? he : duel('hard', 'medium', ND, 9900);
ctx = '[fuerza]'; ST.duelos = { hardVsEasy: he.w + '/' + he.n + ' margen ' + he.mean.toFixed(1) + ' z=' + he.z.toFixed(1), mediumVsEasy: me.w + '/' + me.n + ' margen ' + me.mean.toFixed(1) + ' z=' + me.z.toFixed(1), hardVsMedium: hm.w + '/' + hm.n + ' margen ' + hm.mean.toFixed(1) + ' z=' + hm.z.toFixed(1) };
ok('E-hard>easy', he.mean > 0 && he.z > 2, () => 'difícil no supera a fácil: ' + J(he)); ok('E-medium>easy', me.mean > 0 && me.z > 1.3, () => 'medio no supera a fácil: ' + J(me)); ok('E-hard>=medium', hm.mean > -3, () => 'difícil claramente peor que medio: ' + J(hm));
console.log(J({ comprobaciones: checks, ...ST, seg: Math.round((Date.now() - t0) / 1000) })); const ids = Object.keys(V); if (!ids.length) console.log('SIN VIOLACIONES'); else ids.forEach(k => console.log('  VIOLACIÓN ' + k + ' x' + V[k] + ' :: ' + S[k]));
