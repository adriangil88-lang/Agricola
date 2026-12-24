'use strict';
/* ORÁCULO 18 — PREPARACIÓN, AZAR Y EQUIDAD (estadístico + conservación de cartas).
   Independiente de los oráculos 1-17: no mira acciones ni puntuación, sino que la PREPARACIÓN de la partida sea la del reglamento y el azar sea justo, sin sesgos de asiento, de semilla ni de barajado.
   (P) Conservación y elegibilidad de cartas (1-6 jugadores, semillas secuenciales y aleatorias): manos de 7+7 por jugador; ocupaciones solo con «N+» ≤ nº de jugadores (calculado desde el TEXTO del catálogo,
       no con el código del motor); sin duplicados dentro ni entre manos; mano ∪ mazo = conjunto elegible exacto (partición); mejoras menores: las 52 siempre; solitario: mano completa 7+7.
   (T) Preparación del tablero: 14 cartas de ronda distintas y por etapa exacta (4,3,2,2,2,1), mayores en reserva (10 base; 6 jugadores apilan copias), personas 2 en casa, comida inicial 2/3 (solitario 0), jugador inicial en rango.
   (Q) Equidad estadística con χ² propio (umbral df+5√(2df), p<1e-6 por prueba): (1) posición de cada carta de ronda dentro de su etapa uniforme (identidad×posición); (2) jugador inicial uniforme;
       (3) inclusión de cada ocupación elegible en la mano de CADA asiento uniforme (sin sesgo de asiento, ni de carta); (4) igual para las 52 mejoras; (5) independencia por pares: jugador inicial × primera carta de
       ronda de la etapa 1, y primera ocupación de la mano 0 × primera mejora; (6) semillas SECUENCIALES (1,2,3…) y aleatorias dan las mismas distribuciones (sin correlación de semilla); (7) mismo seed → misma preparación.
   (V) Informativo (no es violación): ventaja del jugador inicial en duelos IA difícil vs difícil sin cartas (la regla compensa con 2 comida).
   Uso: node tests/oracle18.js [semillas por prueba] [seed]   MUT=<id> */
const fs = require('fs'), path = require('path');
const MUT = process.env.MUT || ''; const tmps = [];
function mutate(file, a, b, tag) { let src = fs.readFileSync(path.resolve(__dirname, '../src/' + file), 'utf8'); if (!src.includes(a)) throw new Error('mut: ' + a); src = src.replace(a, b); const tmp = path.resolve(__dirname, '../src/_' + tag + '_mut18.js'); fs.writeFileSync(tmp, src); tmps.push(tmp); const real = require.resolve('../src/' + file); require(tmp); require.cache[real] = require.cache[tmp]; }
process.on('exit', () => tmps.forEach(t => { try { fs.unlinkSync(t); } catch (e) { } }));
if (MUT === 'sattolo') mutate('engine.js', 'const j = Math.floor(rnd(s) * (i + 1));', 'const j = Math.floor(rnd(s) * i);', 'e');
if (MUT === 'start0') mutate('engine.js', 'if (opts.randomStart !== false) s.start = Math.floor(rnd(s) * np);', 'if (opts.randomStart !== false) s.start = Math.floor(rnd(s) * np) % 2 === 0 ? 0 : Math.floor(rnd(s) * np);', 'e');
if (MUT === 'seedcorr') mutate('engine.js', 's.seed = (s.seed + 0x6D2B79F5) | 0; let t = s.seed;', 's.seed = (s.seed + 1) | 0; let t = s.seed;', 'e');
if (MUT === 'seatbias') mutate('cards.js', 'p.hand.occ = occ.slice(i * N, i * N + N - perm.length);', 'p.hand.occ = occ.slice(i * N, i * N + N - perm.length); if (i === 0) p.hand.occ.sort();', 'c');
if (MUT === 'elig') mutate('cards.js', 'parseInt(c.players, 10) <= np', 'parseInt(c.players, 10) <= np + 1', 'c');
if (MUT === 'dealdup') mutate('cards.js', 'p.hand.minor = min.slice(i * N, i * N + N);', 'p.hand.minor = min.slice(i * N, i * N + N); if (i === 1) p.hand.minor[0] = min[0];', 'c');
const E = require('../src/engine.js'), C = require('../src/cards.js'); require('../src/cards_minor_fx.js'); require('../src/cards_occ_fx.js');
const OCC = require('../src/cards_occ_data.js').OCC_DATA, MIN = require('../src/cards_minor_data.js').MINOR_DATA;
const M = +process.argv[2] || 3000; const seed0 = (+process.argv[3] || 18100) >>> 0;
let x0 = seed0; const rnd = () => { x0 |= 0; x0 = x0 + 0x6D2B79F5 | 0; let z = Math.imul(x0 ^ x0 >>> 15, 1 | x0); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
const J = JSON.stringify; let checks = 0, viol = 0, ctx = ''; const seen = {}; const INFO = [];
function chk(rule, ok, info) { checks++; if (!ok) { viol++; seen[rule] = (seen[rule] || 0) + 1; if (seen[rule] <= 3) console.log('VIOLACIÓN', rule, ctx, info === undefined ? '' : J(info).slice(0, 260)); } }
const chi = (obs, exp) => obs.reduce((a, o, i) => a + (o - exp[i]) ** 2 / exp[i], 0);
const thr = df => df + 5 * Math.sqrt(2 * df) + 1;
function chkChi(rule, obs, exp, df, info) { const c = chi(obs, exp); chk(rule, c <= thr(df), Object.assign({ chi2: +c.toFixed(1), thr: +thr(df).toFixed(1), df }, info)); }
const gp = np => Array.from({ length: np }, (_, i) => ({ name: 'P' + i }));
const mk = (np, seed, cards) => (cards ? C : E).newGame({ players: gp(np), seed, settings: { notices: false, cards } });
const elig = np => OCC.filter(c => { const m = /^(\d)\+$/.exec(String(c.players)); return m && +m[1] <= np; }).map(c => c.id).sort();
const STG = [4, 3, 2, 2, 2, 1];

/* (P),(T) conservación, elegibilidad y preparación */
function setupChecks() {
  for (const np of [1, 2, 3, 4, 5, 6]) for (let k = 0; k < 60; k++) {
    const seed = k < 30 ? k + 1 : (rnd() * 2 ** 31) | 0; ctx = `P np${np} s${seed}`; const s = mk(np, seed, true);
    const el = elig(np), allMin = MIN.map(c => c.id).sort();
    const hands = s.players.map(p => p.hand), occAll = [].concat(...hands.map(h => h.occ), s.cardDeck.occ), minAll = [].concat(...hands.map(h => h.minor), s.cardDeck.minor);
    chk('P-hand7', hands.every(h => h.occ.length === 7 && h.minor.length === 7), { np });
    chk('P-occ-partition', J(occAll.slice().sort()) === J(el), { np, got: occAll.length, want: el.length });
    chk('P-min-partition', J(minAll.slice().sort()) === J(allMin), { np, got: minAll.length });
    chk('P-no-dup', new Set(occAll).size === occAll.length && new Set(minAll).size === minAll.length, { np });
    const n = s.roundCards.slice(1, 15); chk('T-14cards', n.length === 14 && new Set(n).size === 14 && s.roundCards.slice(1).every(x => x), { np });
    let o = 0; STG.forEach((len, st) => { const blk = n.slice(o, o + len), want = E.STAGES[st].map(c => c.id).sort(); chk('T-stage', J(blk.slice().sort()) === J(want) && len === E.STAGES[st].length, { np, st }); o += len; });
    chk('T-majors', Object.keys(s.supplyMajors).length === (np >= 6 ? Object.keys(E.MAJORS).length : 10), { np, got: Object.keys(s.supplyMajors).length });
    chk('T-people', s.players.every(p => p.people === 2 && p.placed === 0 && p.newborn === 0 && p.fencesLeft === 15 && p.stablesLeft === 4 && p.cells.filter(c => c === 1).length === 2 && p.house === 'wood'), {});
    chk('T-food', s.players.every((p, i) => p.food === (np === 1 ? 0 : (i === s.start ? 2 : 3))), { np, food: s.players.map(p => p.food), start: s.start });
    chk('T-start', Number.isInteger(s.start) && s.start >= 0 && s.start < np, { start: s.start });
    const t = mk(np, seed, true); chk('Q-same-seed', J(t.roundCards) === J(s.roundCards) && J(t.players.map(p => p.hand)) === J(s.players.map(p => p.hand)) && t.start === s.start, { np });
  }
  chk('P-catalog', OCC.length === 96 && MIN.length === 52 && OCC.every(c => /^\d\+$/.test(String(c.players))), { occ: OCC.length, min: MIN.length });
}

/* (Q) estadística */
function stats(mode) {
  for (const np of [2, 3, 4, 5, 6]) {
    ctx = `Q ${mode} np${np}`;
    const el = elig(np), idx = {}; el.forEach((id, i) => { idx[id] = i; }); const mid = {}; MIN.forEach((c, i) => { mid[c.id] = i; });
    const startC = new Array(np).fill(0), pos = STG.map(len => Array.from({ length: len }, () => new Array(len).fill(0)));
    const occSeat = Array.from({ length: np }, () => new Array(el.length).fill(0)), minSeat = Array.from({ length: np }, () => new Array(MIN.length).fill(0));
    const first = Array.from({ length: np }, () => new Array(E.STAGES[0].length).fill(0)), pair2 = {}; let firstOcc = new Array(el.length).fill(0), firstMin = new Array(MIN.length).fill(0);
    const stageIds = E.STAGES.map(st => st.map(c => c.id).sort());
    for (let k = 0; k < M; k++) {
      const seed = mode === 'seq' ? k + 1 : (rnd() * 2 ** 31) | 0; const s = mk(np, seed, true);
      startC[s.start]++; let o = 1; STG.forEach((len, st) => { s.roundCards.slice(o, o + len).forEach((id, p) => { pos[st][stageIds[st].indexOf(id)][p]++; }); o += len; });
      s.players.forEach((p, i) => { p.hand.occ.forEach(id => occSeat[i][idx[id]]++); p.hand.minor.forEach(id => minSeat[i][mid[id]]++); });
      first[s.start][stageIds[0].indexOf(s.roundCards[1])]++;
      firstOcc[idx[s.players[0].hand.occ[0]]]++; firstMin[mid[s.players[0].hand.minor[0]]]++;
      const a = idx[s.players[0].hand.occ[0]] % 6, b = mid[s.players[0].hand.minor[0]] % 6; pair2[a + ',' + b] = (pair2[a + ',' + b] || 0) + 1;
    }
    chkChi('Q-start', startC, startC.map(() => M / np), np - 1, { np });
    STG.forEach((len, st) => { if (len < 2) return; const obs = [].concat(...pos[st]); chkChi('Q-roundpos-' + st, obs, obs.map(() => M / len), len * len - 1, { np, st }); });
    for (let i = 0; i < np; i++) { chkChi('Q-occ-seat' + i, occSeat[i], occSeat[i].map(() => M * 7 / el.length), el.length - 1, { np, seat: i }); chkChi('Q-min-seat' + i, minSeat[i], minSeat[i].map(() => M * 7 / MIN.length), MIN.length - 1, { np, seat: i }); }
    // asientos entre sí: totales por carta iguales (sin sesgo de asiento): χ² de homogeneidad 2 asientos
    for (let i = 1; i < np; i++) { let c = 0; for (let j = 0; j < el.length; j++) { const a = occSeat[0][j], b = occSeat[i][j]; if (a + b > 0) c += (a - b) ** 2 / (a + b); } chk('Q-occ-homog', c <= thr(el.length - 1), { np, seat: i, chi2: +c.toFixed(1) }); }
    chkChi('Q-firstocc', firstOcc, firstOcc.map(() => M / el.length), el.length - 1, { np }); chkChi('Q-firstmin', firstMin, firstMin.map(() => M / MIN.length), MIN.length - 1, { np });
    // independencia: jugador inicial × primera carta de ronda (tabla np × 4)
    const cols = E.STAGES[0].length; const rt = first.map(r => r.reduce((a, b) => a + b, 0)), ct = first[0].map((_, j) => first.reduce((a, r) => a + r[j], 0)); let c2 = 0; for (let i = 0; i < np; i++) for (let j = 0; j < cols; j++) { const e = rt[i] * ct[j] / M; if (e > 0) c2 += (first[i][j] - e) ** 2 / e; } chk('Q-indep-start-round', c2 <= thr((np - 1) * (cols - 1)), { np, chi2: +c2.toFixed(1) });
    // independencia ocupación×mejora (6×6)
    const rr = new Array(6).fill(0), cc = new Array(6).fill(0); for (const k of Object.keys(pair2)) { const [a, b] = k.split(',').map(Number); rr[a] += pair2[k]; cc[b] += pair2[k]; } let c3 = 0; for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) { const e = rr[a] * cc[b] / M; if (e > 0) c3 += ((pair2[a + ',' + b] || 0) - e) ** 2 / e; } chk('Q-indep-occ-min', c3 <= thr(25), { np, chi2: +c3.toFixed(1) });
  }
}

/* (V) ventaja del jugador inicial (informativo) */
function firstPlayer() {
  const AI = require('../src/ai.js'), W = require('../ai/weights_state.json'); const w = Float64Array.from(W.w); let wins = 0, tot = 0;
  for (let g = 0; g < 60; g++) { const s = E.newGame({ players: gp(2), seed: 18500 + g, settings: { notices: false }, randomStart: false }); E.run(s); const rng = AI.mulberry(g + 3); let n = 0; while (s.pending && !s.over && n++ < 40000) s.pending.options.length && E.choose(s, AI.decide(s, w, 'hard', rng).i); const r = E.score(s); const t = r.rows.map(x => x.total); if (t[0] > t[1]) wins++; else if (t[0] === t[1]) wins += 0.5; tot++; }
  INFO.push('Informativo (V): jugador inicial gana ' + (100 * wins / tot).toFixed(0) + '% en ' + tot + ' duelos IA difícil sin cartas (la regla lo compensa con 2 comida frente a 3).');
}
const safe = f => { try { f(); } catch (e) { chk('EXC', false, { ctx, e: String(e && e.stack || e).split('\n').slice(0, 2).join(' | ') }); } };
const t0 = Date.now(); safe(setupChecks); safe(() => stats('seq')); safe(() => stats('rand')); if (!MUT) safe(firstPlayer);
INFO.forEach(x => console.log(x));
console.log(viol ? 'VIOLACIONES: ' + viol : 'SIN VIOLACIONES', '· comprobaciones:', checks, '· ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
process.exit(viol ? 1 : 0);
