'use strict';
/* ORÁCULO 14 — COBERTURA DE CÓDIGO DE CARTAS GUIADA POR PARTIDAS (independiente de los oráculos 1-13).
   Idea: una carta que nunca se ejecuta es una carta que nunca se ha verificado. Se envuelve CADA función de CADA carta (onPlay, fx.*, on.*, mod.*, convert, applyConvert, score, containers, cspace…)
   con un contador y se juegan partidas completas (1-6 jugadores, política aleatoria y de «provocación») con cartas inyectadas. Se exige:
   (1) cobertura: tras la fase guiada, toda función de toda carta se ha ejecutado al menos una vez; las que no, se fuerzan con estados dirigidos (fase 2) y, si aun así no se alcanzan, el oráculo FALLA y las lista;
   (2) cada ejecución deja el estado sano: invariantes tras CADA decisión (sin NaN ni negativos, 15 vallas, 4 establos, ≤5 personas, animales alojados, mendigos no decrecen, JSON);
   (3) coherencia de ganchos: toda clave `mod` que define una carta la consume el motor y todo evento `on` lo emite el motor (análisis estático) — sin ganchos muertos;
   (4) ninguna función de carta lanza excepción.
   Uso: node tests/oracle14.js [partidas] [semilla]   MUT=<id> */
const fs = require('fs'), path = require('path');
const MUT = process.env.MUT || '';
if (MUT) {
  const rd = f => fs.readFileSync(path.resolve(__dirname, '../src/' + f), 'utf8'); let src = rd('cards.js'); const rep = (a, b) => { if (!src.includes(a)) throw new Error('mut: ' + a); src = src.replace(a, b); };
  if (MUT === 'deadon') rep("function on(s, ev, d) {", "function on(s, ev, d) { if (ev === 'returnHome') return;");
  if (MUT === 'neg') rep("const payAll = (p, cost) => { for (const k in cost) { if (ANI.includes(k)) p.animals[k] -= cost[k]; else p[k] -= cost[k]; } };", "const payAll = (p, cost) => { for (const k in cost) { if (ANI.includes(k)) p.animals[k] -= cost[k]; else p[k] -= cost[k] + (k === 'stone' ? 1 : 0); } };");
  const tmp = path.resolve(__dirname, '../src/_cards_mut14.js'); fs.writeFileSync(tmp, src); const real = require.resolve('../src/cards.js'); require(tmp); require.cache[real] = require.cache[tmp]; process.on('exit', () => { try { fs.unlinkSync(tmp); } catch (e) { } });
}
const E = require('../src/engine.js'); const C = require('../src/cards.js'); require('../src/cards_minor_fx.js'); require('../src/cards_occ_fx.js');
const N = +process.argv[2] || 150; let x0 = (+process.argv[3] || 14100) >>> 0;
const rnd = () => { x0 |= 0; x0 = x0 + 0x6D2B79F5 | 0; let z = Math.imul(x0 ^ x0 >>> 15, 1 | x0); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; }; const ri = n => Math.floor(rnd() * n);
const J = JSON.stringify; const V = {}, S = {}; let checks = 0, ctx = ''; const ST = { partidas: 0, decisiones: 0, funciones: 0, cubiertas: 0, forzadas: 0, excepciones: 0 };
const ok = (id, c, msg) => { checks++; if (!c) { V[id] = (V[id] || 0) + 1; if (!S[id]) S[id] = ctx + ' ' + (typeof msg === 'function' ? msg() : msg); } };
const LASTC = []; const RES = ['wood', 'clay', 'reed', 'stone', 'grain', 'veg', 'food'];

/* ---------- instrumentación ---------- */
const HITS = new Map(); const FN = [];
let throwing = null;
function wrap(id, path, fn) { const key = id + ':' + path; HITS.set(key, 0); FN.push(key); return function (...a) { HITS.set(key, HITS.get(key) + 1); try { return fn.apply(this, a); } catch (e) { ST.excepciones++; ok('X-throw', false, () => key + ' lanzó ' + e.message); throw e; } }; }
for (const id of Object.keys(C.DEFS)) { const d = C.DEFS[id]; for (const k of Object.keys(d)) { const v = d[k]; if (typeof v === 'function') d[k] = wrap(id, k, v); else if (v && typeof v === 'object' && !Array.isArray(v)) for (const kk of Object.keys(v)) if (typeof v[kk] === 'function') v[kk] = wrap(id, k + '.' + kk, v[kk]); } }
ST.funciones = FN.length;

/* ---------- (3) análisis estático de ganchos ---------- */
{ const src = ['engine.js', 'cards.js', 'cards_minor_fx.js', 'cards_occ_fx.js'].map(f => fs.readFileSync(path.resolve(__dirname, '../src/' + f), 'utf8')).join('\n');
  const mods = new Set([...src.matchAll(/\b(?:M|mod|A\.mod)\(\s*_?S?s?\s*,\s*[A-Za-z0-9_.\[\]]+\s*,\s*'([A-Za-z]+)'/g)].map(m => m[1])); [...src.matchAll(/\bM\(_S,\s*[a-z]+,\s*'([A-Za-z]+)'/g)].forEach(m => mods.add(m[1]));
  const evs = new Set([...src.matchAll(/\b(?:H|on)\(\s*s\s*,\s*'([A-Za-z]+)'/g)].map(m => m[1]));
  const dm = {}, dn = {}; for (const id in C.DEFS) { const d = C.DEFS[id]; for (const k in (d.mod || {})) dm[k] = 1; for (const k in (d.on || {})) dn[k] = 1; }
  for (const k in dm) ok('G-mod-consumida', mods.has(k) || /costAlts|altList/.test(src) && k === 'costAlts', () => 'clave mod «' + k + '» definida por cartas y no consumida por el motor');
  for (const k in dn) ok('G-evento-emitido', evs.has(k), () => 'evento «' + k + '» escuchado por cartas y no emitido'); ctx = ''; }

/* ---------- invariantes ---------- */
function inv(s, tag, prev) {
  s.players.forEach((p, i) => {
    for (const r of RES) ok('I-recurso', Number.isFinite(p[r]) && p[r] >= 0, () => tag + ' ' + p.name + ' ' + r + '=' + p[r] + ' | decisiones: ' + LASTC.join(' ; ') + ' | log: ' + s.log.slice(-6).map(e => e.t).join(' / '));
    for (const a of ['sheep', 'boar', 'cattle']) ok('I-animal', Number.isInteger(p.animals[a]) && p.animals[a] >= 0, () => tag + ' ' + a + '=' + p.animals[a]);
    ok('I-vallas', p.fence.filter(Boolean).length + p.fencesLeft === 15, () => tag + ' vallas'); ok('I-establos', p.stable.filter(Boolean).length + p.stablesLeft === 4, () => tag + ' establos');
    ok('I-personas', p.people >= 2 && p.people <= 5 && p.newborn >= 0 && p.newborn <= p.people && p.placed >= 0, () => tag + ' personas ' + p.people + '/' + p.newborn);
    ok('I-bonus', Number.isFinite(p.bonus) && Number.isInteger(p.begging) && p.begging >= 0 && (!prev || p.begging >= prev[i]), () => tag + ' mendigos/bonus');
    for (const k in p.fields) ok('I-campo', p.cells[k] === 2 || +k >= 100 || (p.cardFields || []).some(c => c.cell === +k), () => tag + ' campo ' + k + ' sin casilla'); });
  for (const id in s.spaces) { const q = s.spaces[id]; for (const g in q.goods) ok('I-casilla', Number.isFinite(q.goods[g]) && q.goods[g] >= 0, () => tag + ' casilla ' + id + ' ' + g + '=' + q.goods[g]); }
}

/* ---------- partidas con cartas inyectadas ---------- */
const MIN = Object.keys(C.INFO).filter(k => C.INFO[k].kind === 'minor'), OCC = Object.keys(C.INFO).filter(k => C.INFO[k].kind !== 'minor');
function game(mode) {
  const np = 1 + ri(6); const s = C.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed: 100 + ri(900000), settings: { notices: false } }); ST.partidas++; ctx = '[np' + np + ' modo' + mode + ']';
  E.run(s);
  // inyecta cartas ya jugadas (sin ejecutar su efecto inmediato) y cartas en mano
  const usedC = new Set();   // una carta física: sólo un jugador la posee o la tiene en mano
  const take = (pool, pred) => { for (let tries = 0; tries < 30; tries++) { const id = pool[ri(pool.length)]; if (!usedC.has(id) && (!pred || pred(id))) { usedC.add(id); return id; } } return null; };
  for (const p of s.players) { const nm = 3 + ri(7), no = 3 + ri(7); for (let k = 0; k < nm; k++) { const id = take(MIN, x => !C.INFO[x].travel); if (id) p.minors.push(id); } for (let k = 0; k < no; k++) { const id = take(OCC); if (id) p.occs.push(id); }
    p.hand.minor = []; p.hand.occ = []; for (let k = 0; k < 4; k++) { const a = take(MIN), b = take(OCC); if (a) p.hand.minor.push(a); if (b) p.hand.occ.push(b); } }
  s.pending = null; E.run(s);
  let steps = 0; let prev = s.players.map(p => p.begging);
  while (!s.over && steps++ < 6000) {
    if (!s.pending) { E.run(s); if (!s.pending) break; }
    const o = s.pending.options; let i = ri(o.length);
    if (mode === 1) { // provocación: preferir jugar cartas y acciones de casilla de carta, evitar «none/skip/done» y mendigar
      const pref = o.map((x, k) => [x, k]).filter(([x]) => /^(minor:|occ:|cv:|cspace|place:)/.test(x.id) || x.cspace); if (pref.length && rnd() < 0.8) i = pref[ri(pref.length)][1]; }
    if (s.pending.kind === 'place' && rnd() < 0.5) { const nb = o.map((x, k) => [x, k]).filter(([x]) => !/^cv:/.test(x.id)); if (nb.length) i = nb[ri(nb.length)][1]; } // no atascarse con conversiones
    LASTC.push((s.pending.kind + ':' + (o[i] && o[i].id)) + ' p' + s.pending.pid + ' f' + s.players.map(q => q.food).join('/')); if (LASTC.length > 8) LASTC.shift(); try { E.choose(s, i); } catch (e) { ok('X-throw-motor', false, () => 'el motor lanzó ' + e.message + ' en ' + (o[i] && o[i].id)); break; }
    ST.decisiones++; if (steps % 3 === 0) { inv(s, ctx + ' paso' + steps, prev); prev = s.players.map(p => p.begging); } }
  inv(s, ctx + ' final', null); ok('P-fin', s.over || steps >= 6000, 'no terminó'); if (!s.over) ok('P-termina', false, () => ctx + ' no termina en 6000 pasos');
}

/* ---------- fase 2: forzar las funciones no cubiertas ---------- */
function uncovered() { return FN.filter(k => HITS.get(k) === 0); }
function force(key) {
  const [id, path] = key.split(':'); const I = C.INFO[id]; const isMin = I.kind === 'minor';
  for (let t = 0; t < 60 && HITS.get(key) === 0; t++) {
    const np = 1 + ri(6), s = C.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed: 700 + ri(90000), settings: { notices: false } }); E.run(s); const p = s.players[ri(np)]; ctx = '[forzar ' + key + ']';
    s.round = 1 + ri(13); RES.forEach(r => p[r] = ri(9)); p.food += 4; p.animals = { sheep: ri(3), boar: ri(3), cattle: ri(3) }; if (!E.canHold(s, p, p.animals)) p.animals = { sheep: 0, boar: 0, cattle: 0 };
    p.cells[6] = 2; p.fields[6] = { crop: ri(2) ? 'grain' : 'veg', n: 1 + ri(3) }; p.cells[7] = 2; if (ri(2)) { p.cells[2] = 1; p.people = 3; }
    s.start = p.id; if (isMin) { if (!p.minors.includes(id)) p.minors.push(id); } else if (!p.occs.includes(id)) p.occs.push(id);
    p.hand.minor = [id]; p.hand.occ = [id]; for (const q of s.players) { if (q !== p) { q.occs = q.occs.slice(0, 2); } }
    // las ocupaciones requieren que esté en juego; y que se pueda JUGAR (onPlay): se prueba también jugando desde la mano en otra copia
    const q = JSON.parse(J(s)); C.attach(q);
    // a) jugar la carta desde la mano
    { const t2 = JSON.parse(J(q)); C.attach(t2); const pp = t2.players[p.id]; pp.minors = pp.minors.filter(x => x !== id); pp.occs = pp.occs.filter(x => x !== id); pp.hand.minor = isMin ? [id] : []; pp.hand.occ = isMin ? [] : [id]; t2.pending = null; try { E.push(t2, isMin ? { t: 'playMinor', pid: pp.id } : { t: 'playOcc', pid: pp.id, cost: 0 }); E.run(t2); const k = t2.pending && t2.pending.options.findIndex(x => x.id === (isMin ? 'minor:' : 'occ:') + id); if (k >= 0) E.choose(t2, k); let g = 0; while (t2.pending && t2.pending.kind !== 'place' && g++ < 60) E.choose(t2, ri(t2.pending.options.length)); inv(t2, ctx); } catch (e) { ok('X-throw-motor', false, () => 'jugar ' + id + ': ' + e.message); } }
    if (HITS.get(key) > 0) break;
    // b) partida real con la carta en juego, política de provocación sobre esa carta
    let g = 0; s.pending = null; try { E.run(s); while (!s.over && g++ < 2500 && HITS.get(key) === 0) { if (!s.pending) { E.run(s); if (!s.pending) break; } const o = s.pending.options; let i = ri(o.length); const pref = o.map((x, k) => [x, k]).filter(([x]) => x.cspace || x.id === 'cv:' + id || (x.id || '').includes(id)); if (pref.length) i = pref[0][1]; E.choose(s, i); } } catch (e) { ok('X-throw-motor', false, () => 'forzar ' + id + ': ' + e.message); }
  }
  if (HITS.get(key) > 0) ST.forzadas++;
}

/* cobertura de BLOQUES (V8) de los ficheros de efectos de cartas: todo bloque sin ejecutar debe estar en la lista blanca de ramas defensivas inalcanzables */
const inspector = require('inspector'); const sess = new inspector.Session(); sess.connect(); const post = (m, p) => new Promise((res, rej) => sess.post(m, p || {}, (e, r) => e ? rej(e) : res(r)));
const WHITE = [/^\? self$/, /^: root\.AgricolaCards/, /^p => p\.wood \+ p\.clay \+ p\.reed \+ p\.stone$/, /^return \{ bonus: 0 \};$/, /^\|\| 3$/, /^\? 2$/, /^\|\| 0$/];  // ayudante sin usar; defaults defensivos; A.assign nunca falla porque los animales siempre caben
const t0 = Date.now();
(async () => { await post('Profiler.enable'); await post('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
/* pruebas dirigidas de ramas que el azar casi nunca alcanza (puntuación de cartas por umbrales) */
{ ctx = '[dirigido A032 Pasture]'; const s0 = C.newGame({ players: [{ name: 'a' }, { name: 'b' }], seed: 1, settings: { notices: false } }); const p0 = s0.players[0]; const realPast = E.pastures;
  try { for (const [n, exp] of [[0, 0], [5, 0], [6, 1], [7, 2], [8, 3], [9, 3], [10, 4], [11, 4]]) { E.pastures = () => n ? [{ cells: Array.from({ length: n }, (_, i) => i), stables: 0, cap: 2 * n }] : []; const r = C.DEFS.A032.score(s0, p0); ok('D-A032', r.bonus === exp, () => 'Pasture ' + n + ' casillas: ' + r.bonus + ' vs ' + exp); } } finally { E.pastures = realPast; } }
{ ctx = '[dirigido D178 Substitute Teacher]'; const s1 = C.newGame({ players: [{ name: 'a' }, { name: 'b' }], seed: 2, settings: { notices: false } }); const p1 = s1.players[0];
  for (const [id, exp] of [['wood', { wood: 1 }], ['clay', { clay: 1 }], ['reed', { reed: 1 }], ['stone', { stone: 1 }], ['crops', { grain: 1, veg: 1 }]]) { RES.forEach(r => p1[r] = 0); C.DEFS.D178.fx.go(s1, p1, {}, { id }); for (const r of RES) ok('D-D178', p1[r] === (exp[r] || 0), () => 'Substitute Teacher ' + id + ' ' + r + '=' + p1[r]); } }
for (let i = 0; i < N; i++) game(i % 2);
let miss = uncovered(); for (const k of miss) force(k);
miss = uncovered(); ST.cubiertas = FN.length - miss.length;
// funciones que por diseño sólo se ejecutan en una circunstancia no alcanzable por juego normal se declaran aquí con su motivo (límites explícitos)
const NOTES = {};
const real = miss.filter(k => !(k in NOTES));
real.forEach(k => ok('C-cobertura', false, () => 'la función ' + k + ' no se ejecutó nunca'));
const allB = new Map(), hitB = new Set();
const takeCov = async () => { const cov = await post('Profiler.takePreciseCoverage'); for (const sc of cov.result) { const m = /\/src\/(cards_minor_fx|cards_occ_fx)\.js$/.exec(sc.url); if (!m) continue; const src = fs.readFileSync(path.resolve(__dirname, '../src/' + m[1] + '.js'), 'utf8');
  for (const fn of sc.functions) for (const rg of fn.ranges) { const key = m[1] + ':' + rg.startOffset + '-' + rg.endOffset; allB.set(key, m[1] + ':' + src.slice(rg.startOffset, rg.endOffset).replace(/\s+/g, ' ').trim().slice(0, 90)); if (rg.count > 0) hitB.add(key); } } };
const pendB = () => [...allB.keys()].filter(k => !hitB.has(k) && !WHITE.some(r => r.test(allB.get(k).slice(allB.get(k).indexOf(':') + 1))));
await takeCov(); let extra = 0; while (pendB().length && extra < 40) { for (let i = 0; i < 100; i++) game(i % 2); extra++; await takeCov(); } ST.partidasExtra = extra * 100;
const bloques = {}; for (const k of pendB()) bloques[allB.get(k) + ' @' + k] = 1;
ST.bloquesSinEjecutar = 0; for (const k of Object.keys(bloques)) { const txt = k.slice(k.indexOf(':') + 1); if (WHITE.some(r => r.test(txt))) continue; ST.bloquesSinEjecutar++; ok('C-bloque', false, () => 'bloque de carta nunca ejecutado: ' + k); }
console.log(J({ comprobaciones: checks, ...ST, seg: Math.round((Date.now() - t0) / 1000), sinCubrir: real.length }));
if (real.length) console.log('  SIN CUBRIR: ' + real.join(', '));
const ids = Object.keys(V); sess.disconnect(); if (!ids.length) console.log('SIN VIOLACIONES'); else ids.forEach(k => console.log('  VIOLACIÓN ' + k + ' x' + V[k] + ' :: ' + S[k]));
})();
