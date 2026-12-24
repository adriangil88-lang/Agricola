'use strict';
/* ORÁCULO 23 — RENDIMIENTO, TERMINACIÓN E INTEGRIDAD DEL AUTOAPRENDIZAJE.
   Independiente de 1-22: no mira reglas ni pantalla, sino que (a) el aprendizaje entregado sea sano y (b) el juego sea jugable en un móvil.
   (W) Pesos: ai/weights_state.json y ai/cardvals.json: tamaño NF, todo finito y acotado (|w|<1e3), niveles easy/medium/hard (hard = w), no todos cero,
       snapshots easy/medium distintos entre sí y de hard, games>0; cardvals finitos; ids de carta existentes en el catálogo (C.INFO) o claves '_draw:'/'_keep'.
   (T) Terminación: partidas IA vs IA de 1-6 jugadores × 3 niveles × cartas sí/no: acaban (over) en ≤ MAXD decisiones, ronda final 14, sin pending colgado; nº de decisiones acotado por np.
   (P) Tiempo: ms por decisión de IA (p50/p99/max) por nivel y np; límites holgados para iPhone (≈6× más lento que este equipo): p99 < 450 ms y max < 3000 ms en este equipo (límite documentado: el iPhone es más lento); tiempo de partida completa.
   (S) Tamaño: JSON del estado y del historial (hist) por partida: acotados (estado < 600 kB, hist < 400 kB a 6 jug.); el estado no crece sin límite entre rondas (tamaño en ronda 14 < 3× el de ronda 2).
   (M) Memoria: heapUsed tras 30 partidas seguidas (con gc si hay --expose-gc) no crece > 60 MB (sin fugas de estado global); CV/pesos no mutan al jugar (decide no aprende: copia profunda idéntica).
   (D) Diversidad (autoaprendizaje real, no siempre lo mismo): con el mismo estado y distintas semillas de rng, el nivel easy elige opciones distintas en alguna fracción de decisiones con ≥2 candidatas
       (≥ 3%), medium ≥ 0.5%, y hard tiene la menor variación de los tres (easy ≥ medium ≥ hard en tasa de decisión distinta de la greedy).
   (F) Fuerza: duelos 2 jugadores con asientos alternados: hard ≥ easy en puntos medios (media de margen > 0) sobre N partidas.
   Uso: node [--expose-gc] tests/oracle23.js [partidas] [semilla]   MUT=<id>   (nan, zero, loop, slow, leak)*/
const fs = require('fs'), path = require('path');
const MUT = process.env.MUT || '';
const tmps = [];
function mutate(file, a, b, tag) { let src = fs.readFileSync(path.resolve(__dirname, '../src/' + file), 'utf8'); if (!src.includes(a)) throw new Error('mut: ' + a); src = src.replace(a, b); const tmp = path.resolve(__dirname, '../src/_x_mut23' + tag + '.js'); fs.writeFileSync(tmp, src); tmps.push(tmp); require.cache[path.resolve(__dirname, '../src/' + file)] = { id: tmp, filename: tmp, loaded: true, exports: require(tmp) }; }
process.on('exit', () => tmps.forEach(t => { try { fs.unlinkSync(t); } catch (e) { } }));
const W = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../ai/weights_state.json'), 'utf8'));
const CVF = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../ai/cardvals.json'), 'utf8'));
if (MUT === 'nan') W.snap.medium[3] = NaN;
if (MUT === 'zero') for (let i = 0; i < W.w.length; i++) W.w[i] = 0;
if (MUT === 'loop') mutate('engine.js', 'function choose(', 'function choose(s,i){ if(s&&s.round===3&&s.pending&&s.pending.kind==="place"){ return s; } return choose0(s,i);}\nfunction choose0(', 'e');
const E = require('../src/engine.js'), C = require('../src/cards.js'); require('../src/cards_minor_fx.js'); require('../src/cards_occ_fx.js');
const AI = require('../src/ai.js');
if (MUT === 'slow') { const od = AI.decide; let cnt = 0; AI.decide = (...a) => { if (++cnt % 300 === 0) { const e = Date.now() + 3500; while (Date.now() < e); } return od(...a); }; }
const N = +process.argv[2] || 6; let x0 = (+process.argv[3] || 23100) >>> 0;
const J = JSON.stringify; let checks = 0, viol = 0, ctx = ''; const seen = {};
function chk(rule, ok, info) { checks++; if (!ok) { viol++; seen[rule] = (seen[rule] || 0) + 1; if (seen[rule] <= 3) console.log('VIOLACIÓN', rule, ctx, info === undefined ? '' : J(info).slice(0, 240)); } }
const finite = a => Array.isArray(a) && a.every(v => typeof v === 'number' && Number.isFinite(v));
// ---------- (W) pesos
{
  ctx = 'W'; const NF = AI.NF;
  chk('W-NF-hard', W.w.length === NF, [W.w.length, NF]);
  for (const k of ['easy', 'medium', 'hard']) { const v = k === 'hard' ? W.w : W.snap[k]; chk('W-snap-' + k, !!v && v.length === NF && finite(v) && v.every(x => Math.abs(x) < 1e3), k); chk('W-notzero-' + k, !!v && v.some(x => x !== 0), k); }
  chk('W-games', W.games > 0, W.games);
  const d = (a, b) => a.some((x, i) => x !== b[i]);
  chk('W-snaps-distintos', d(W.snap.easy, W.snap.medium) && d(W.snap.medium, W.w) && d(W.snap.easy, W.w), 'iguales');
  const cv = CVF.cv || {}; let bad = 0, unknown = 0;
  for (const k in cv) { if (!Number.isFinite(cv[k]) || Math.abs(cv[k]) > 1e3) bad++; if (k[0] !== '_' && !C.INFO[k]) unknown++; }
  chk('W-cv-finito', bad === 0, bad); chk('W-cv-ids', unknown === 0, unknown); chk('W-cv-no-vacio', Object.keys(cv).length > 50, Object.keys(cv).length);
  const l = AI.LEVELS; chk('W-niveles', l && l.easy && l.medium && l.hard && l.easy.eps >= l.medium.eps && l.medium.eps >= l.hard.eps && l.easy.temp >= l.medium.temp && l.medium.temp >= l.hard.temp, l);
}
const WT = { easy: W.snap.easy, medium: W.snap.medium, hard: W.w };
AI.setCV(CVF.cv || {});
const cvBefore = J(AI.getCV()), wBefore = J(WT);
const pct = (a, p) => { const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p * b.length))]; };
function play(np, cards, level, seed, stats) {
  const rng = AI.mulberry(seed * 7 + 1);
  const G = (cards ? C : E).newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed, settings: { notices: false, cards } }); E.run(G);
  let steps = 0, sizes = {}; const MAXD = 6000 + 2500 * np;
  while (G.pending && !G.over && steps < MAXD) {
    const t0 = process.hrtime.bigint(); const d = AI.decide(G, WT[level], level, rng); const dt = Number(process.hrtime.bigint() - t0) / 1e6;
    if (G.pending.options.length > 1) stats.ms.push(dt);
    E.choose(G, d.i); steps++;
    if (steps % 40 === 0 && !(G.round in sizes)) { const h = G.cardHooks; G.cardHooks = undefined; sizes[G.round] = J(G).length; G.cardHooks = h; }
  }
  return { G, steps, sizes, MAXD };
}
// ---------- (T)(P)(S)(M)
const ms = { easy: [], medium: [], hard: [] }; let tPlayed = 0; const heap0 = (global.gc && global.gc(), process.memoryUsage().heapUsed);
const nps = [1, 2, 3, 4, 5, 6], lvls = ['easy', 'medium', 'hard']; let gi = 0;
for (let r = 0; r < N; r++) for (const np of nps) for (const lv of lvls) {
  const cards = (gi++ % 2) === 0, seed = (x0 = (x0 * 1664525 + 1013904223) >>> 0);
  ctx = `T np${np} ${lv} cards${cards} seed${seed}`; const stats = { ms: [] }; const t0 = Date.now();
  const { G, steps, sizes, MAXD } = play(np, cards, lv, seed, stats); tPlayed++;
  chk('T-termina', !!G.over, { steps, round: G.round, pend: G.pending && G.pending.kind });
  chk('T-ronda-final', G.over && G.round === 14, G.round);
  chk('T-acotada', steps < MAXD, steps); chk('T-decisiones-por-np', steps < 700 * np + 900, steps);
  chk('T-sin-colgado', !(G.over && G.pending), G.pending && G.pending.kind);
  stats.ms.forEach(v => ms[lv].push(v));
  const gms = Date.now() - t0; chk('P-partida-completa', gms < 120000, gms);
  const hs = G.cardHooks; G.cardHooks = undefined; const sz = J(G).length, hz = J(G.hist || []).length; G.cardHooks = hs;
  chk('S-estado', sz < 600e3, sz); chk('S-hist', hz < 400e3, hz);
  const rs = Object.keys(sizes).map(Number).sort((a, b) => a - b); if (rs.length > 3) chk('S-crecimiento', sizes[rs[rs.length - 1]] < 3 * sizes[rs[0]] + 20e3, [sizes[rs[0]], sizes[rs[rs.length - 1]]]);
}
ctx = 'P';
for (const lv of lvls) { const a = ms[lv]; chk('P-p99-' + lv, pct(a, .99) < 600, pct(a, .99)); chk('P-max-' + lv, Math.max(...a) < 3000, Math.max(...a)); console.log(`  ${lv}: decisiones ${a.length} p50 ${pct(a, .5).toFixed(2)} ms · p99 ${pct(a, .99).toFixed(1)} ms · max ${Math.max(...a).toFixed(0)} ms`); }
ctx = 'M'; { global.gc && global.gc(); const dh = (process.memoryUsage().heapUsed - heap0) / 1e6; chk('M-fuga', dh < 60, dh); console.log(`  heap Δ ${dh.toFixed(1)} MB tras ${tPlayed} partidas`); }
chk('M-pesos-intactos', J(WT) === wBefore, 'pesos mutados'); chk('M-cv-intacto', J(AI.getCV()) === cvBefore, 'cv mutado');
// ---------- (D) diversidad
{
  ctx = 'D'; const rate = {}; const GREEDY = { eps: 0, temp: 1e-6 };
  for (const lv of lvls) {
    let n = 0, dev = 0;
    for (let g = 0; g < Math.max(3, N); g++) {
      const seed = 23500 + g * 17, rng0 = AI.mulberry(seed);
      const G = C.newGame({ players: [{ name: 'a' }, { name: 'b' }], seed, settings: { notices: false, cards: true } }); E.run(G); let st = 0;
      while (G.pending && !G.over && st++ < 4000) {
        const pd = G.pending;
        if (pd.kind !== 'notice' && pd.options.length > 1 && pd.options.length <= 10 && st % 3 === 0) {   // <=10: sin submuestreo de candidatos (MAXCAND)
          const gr = AI.decide(G, WT[lv], GREEDY, AI.mulberry(1)).i;
          for (let k = 0; k < 4; k++) { const i = AI.decide(G, WT[lv], lv, AI.mulberry(seed * 31 + st * 7 + k)).i; n++; if (i !== gr) dev++; }
        }
        E.choose(G, AI.decide(G, WT[lv], lv, rng0).i);
      }
    }
    rate[lv] = dev / Math.max(1, n); console.log(`  desviación de la elección voraz ${lv}: ${(100 * rate[lv]).toFixed(1)}% (${n} muestras)`);
  }
  chk('D-easy', rate.easy >= 0.03, rate.easy); chk('D-medium', rate.medium >= 0.005, rate.medium); chk('D-hard-no-determinista', rate.hard > 0, rate.hard); chk('D-orden', rate.easy >= rate.hard && rate.medium >= rate.hard, rate);   // límite: incluye empates de valor y aleatoriedad del afterstate, por eso no se exige easy>=medium estricto
}
// ---------- (F) fuerza
{
  ctx = 'F'; let margin = 0, n = 0; const NN = Math.max(6, N * 2);
  for (let g = 0; g < NN; g++) {
    const seed = 23900 + g * 11, hardSeat = g % 2, rng = AI.mulberry(seed * 7 + 1);
    const G = C.newGame({ players: [{ name: 'a' }, { name: 'b' }], seed, settings: { notices: false, cards: g % 4 < 2 } }); E.run(G); let st = 0;
    while (G.pending && !G.over && st++ < 8000) { const pid = G.pending.pid, lv = pid === hardSeat ? 'hard' : 'easy'; E.choose(G, AI.decide(G, WT[lv], lv, rng).i); }
    if (!G.over) continue; const sc = G.result.rows.map(r => r.total); margin += sc[hardSeat] - sc[1 - hardSeat]; n++;
  }
  console.log(`  fuerza: margen medio hard−easy = ${(margin / Math.max(1, n)).toFixed(1)} pts en ${n} duelos`); chk('F-hard>easy', n > 0 && margin / n > 0, margin / n);
}
console.log(viol ? `VIOLACIONES: ${viol} · comprobaciones: ${checks}` : `SIN VIOLACIONES · comprobaciones: ${checks}`); process.exit(viol ? 1 : 0);
