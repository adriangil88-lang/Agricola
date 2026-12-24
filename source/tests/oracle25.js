'use strict';
/* ORÁCULO 25 — METAMÓRFICO (simetrías del juego, sin modelo de reglas).
   Independiente de 1-24: no compara con el reglamento sino con LA MISMA PARTIDA TRANSFORMADA. Si el motor es correcto, ciertas transformaciones no pueden cambiar el resultado:
   (R) ROTACIÓN DE ASIENTOS: partida A con np jugadores; partida B igual pero cada jugador i pasa al asiento (i+k)%np (misma mano/cartas, jugador inicial desplazado k, nombres y colores distintos).
       Con las mismas decisiones (por id de opción) B debe: tener el mismo tipo de decisión y las mismas opciones en cada paso, con el jugador (pid+k)%np; mismo estado inicial por jugador; mismas puntuaciones finales rotadas
       (total y cada fila de categoría), mismo nº de rondas y de decisiones; y los espacios de acción (acumulaciones, bienes) idénticos tras cada ronda (los espacios no dependen del asiento).
   (N) NOMBRES/COLORES/HUMANO-IA: renombrar jugadores o marcar human no cambia nada del estado de juego (se compara el estado serializado sin campos de identidad).
   (S) SEMILLA: partidas con la misma semilla y las mismas decisiones son idénticas; con semillas distintas el orden de rondas o la mano difieren (la semilla sí actúa) — con cartas y sin ellas.
   (P) PERMUTACIÓN DE OPCIONES: el resultado de elegir la opción con id X no depende de en qué posición de la lista esté: se reordena aleatoriamente la lista de opciones en una copia y se elige por id; estado resultante idéntico.
   Cubre 2-6 jugadores (R,N,P) y 1-6 (S), con y sin cartas. Límites documentados al final del informe.
   Uso: node tests/oracle25.js [partidas] [semilla]   MUT=<id>  (seatbias, nameleak, seedignore, posdep)*/
const fs = require('fs'), path = require('path');
const MUT = process.env.MUT || '';
const tmps = [];
function mutate(file, a, b, tag) { let src = fs.readFileSync(path.resolve(__dirname, '../src/' + file), 'utf8'); if (!src.includes(a)) throw new Error('mut: ' + a); src = src.replace(a, b); const tmp = path.resolve(__dirname, '../src/_x_mut25' + tag + '.js'); fs.writeFileSync(tmp, src); tmps.push(tmp); require.cache[path.resolve(__dirname, '../src/' + file)] = { id: tmp, filename: tmp, loaded: true, exports: require(tmp) }; }
process.on('exit', () => tmps.forEach(t => { try { fs.unlinkSync(t); } catch (e) { } }));
const J = JSON.stringify; let checks = 0, viol = 0, ctx = ''; const seen = {};
function chk(rule, ok, info) { checks++; if (!ok) { viol++; seen[rule] = (seen[rule] || 0) + 1; if (seen[rule] <= 3) console.log('VIOLACIÓN', rule, ctx, info === undefined ? '' : J(info).slice(0, 260)); } }
if (MUT === 'seatbias') mutate('engine.js', '(i === s.start ? 2 : 3)', '(i === s.start ? 2 : (np === 4 && i === 3 ? 4 : 3))', 'a');
if (MUT === 'nameleak') mutate('engine.js', 'const o = pend.options[i]; s.pending = null;', 'const o = pend.options[i]; if (s.players[0].name === "Fito" || s.players[0].name === "z") s.players[0].wood += (s.round === 5 ? 1 : 0); s.pending = null;', 'b');
if (MUT === 'seedignore') mutate('engine.js', 'np, seed: opts.seed | 0 || 12345,', 'np, seed: 12345,', 'c');
if (MUT === 'posdep') mutate('engine.js', 'const o = pend.options[i]; s.pending = null;', 'const o = pend.options[i]; if (i === 2 && pend.options.length > 5 && pend.kind === "place") s.players[pend.pid].food += 1; s.pending = null;', 'd');
const E = require('../src/engine.js');
const C = require('../src/cards.js'); require('../src/cards_minor_fx.js'); require('../src/cards_occ_fx.js');
const N = +process.argv[2] || 20; let x0 = (+process.argv[3] || 25100) >>> 0;
const rnd = () => { x0 |= 0; x0 = x0 + 0x6D2B79F5 | 0; let z = Math.imul(x0 ^ x0 >>> 15, 1 | x0); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
const ri = n => Math.floor(rnd() * n);
const clone = s => { const h = s.cardHooks; s.cardHooks = undefined; const c = JSON.parse(J(s)); s.cardHooks = h; if (C.attach) C.attach(c); return c; };
const NAMES = ['Ana', 'Bruno', 'Carla', 'Diego', 'Eva', 'Fito'];
function mk(np, cards, seed, o) {
  o = o || {}; const names = o.names || NAMES.slice(0, np);
  const G = (cards ? C : E).newGame({ players: names.map(n => ({ name: n, human: !!o.human })), seed, startPlayer: o.start, settings: { notices: false, cards } }); E.run(G); return G;
}
const strip = (s, drop) => { const c = clone(s); delete c.cardHooks; delete c.log; c.players.forEach(p => { delete p.name; delete p.human; if (drop) { delete p.id; delete p.color; } }); return c; };
const idOf = o => String(o.id != null ? o.id : o.label);
function rotateIds(str, k, np) { return str; }
// ---------- (R) rotación de asientos
function rotation(np, cards, seed, k) {
  const sA = ri(np), A = mk(np, cards, seed, { start: sA });
  const B = mk(np, cards, seed, { start: (sA + k) % np, names: NAMES.slice(0, np).reverse(), human: true });
  if (cards) { // mismas manos en los asientos rotados
    for (let i = 0; i < np; i++) { B.players[(i + k) % np].hand = JSON.parse(J(A.players[i].hand)); }
    B.cardDeck = JSON.parse(J(A.cardDeck)); if (A.cardPool) B.cardPool = JSON.parse(J(A.cardPool));
  }
  const rotTag = `rot${k}`; ctx = `R np${np} cards${cards} seed${seed} ${rotTag}`;
  // estado inicial por jugador (sin identidad)
  const idn = p => { const q = JSON.parse(J(p)); delete q.id; delete q.name; delete q.human; delete q.color; return q; };
  let setupOk = true; for (let i = 0; i < np; i++) if (J(idn(A.players[i])) !== J(idn(B.players[(i + k) % np]))) { setupOk = false; chk('R-setup-jugador', false, { i, a: idn(A.players[i]), b: idn(B.players[(i + k) % np]) }); break; }
  if (!setupOk) return;
  let steps = 0, roundA = -1;
  while (A.pending && !A.over && steps++ < 12000) {
    if (!B.pending) { chk('R-B-sin-pending', false, { steps, kind: A.pending.kind }); return; }
    const pa = A.pending, pb = B.pending;
    if (pa.kind !== pb.kind) { chk('R-tipo', false, { steps, a: pa.kind, b: pb.kind }); return; }
    if (pb.pid !== (pa.pid + k) % np) { chk('R-jugador-turno', false, { steps, kind: pa.kind, a: pa.pid, b: pb.pid, k, np }); return; }
    const ia = pa.options.map(idOf), ib = pb.options.map(idOf);
    const firstArt = cards && steps === 1;   // artefacto: la 1.ª lista de B se generó antes de intercambiar las manos
    if (!firstArt && J(ia) !== J(ib)) { chk('R-opciones', false, { steps, kind: pa.kind, only_a: ia.filter(x => !ib.includes(x)), only_b: ib.filter(x => !ia.includes(x)), start: [A.start, B.start] }); return; }
    // espacios idénticos al cambiar de ronda
    if (A.round !== roundA) { roundA = A.round; chk('R-ronda', A.round === B.round, [A.round, B.round]); chk('R-espacios', J(spaceSig(A)) === J(spaceSig(B)), roundA); }
    let i = ri(pa.options.length); if (pa.kind === 'notice') i = 0;
    if (firstArt) { const cand = ia.map((x, j) => j).filter(j => ib.includes(ia[j])); i = cand[ri(cand.length)]; }
    E.choose(A, i); E.choose(B, firstArt ? ib.indexOf(ia[i]) : i);
  }
  chk('R-termina', !!A.over && !!B.over, [!!A.over, !!B.over]); if (!A.over) return;
  const ra = A.result.rows, rb = B.result.rows;
  for (let i = 0; i < np; i++) { const x = ra[i], y = rb[(i + k) % np]; chk('R-puntos', x.total === y.total, { i, a: x.total, b: y.total }); chk('R-filas', J(x) === J(y), { i, x, y }); }
  chk('R-puntos-vector', J(ra.map(r => r.total)) === J(rb.map((r, j) => rb[(j + k) % np].total)), [ra.map(r => r.total), rb.map(r => r.total), k]);
  chk('R-decisiones', J(A.log.length) === J(B.log.length), [A.log.length, B.log.length]);
  chk('R-jugador-final', J(strip(A, true).players.map(p => idnorm(p))) === J(rotArr(strip(B, true).players, k, np).map(p => idnorm(p))), 'estado final por jugador');
}
const idnorm = p => { const q = JSON.parse(J(p)); delete q.id; return q; };
const rotArr = (arr, k, np) => arr.map((_, i) => arr[(i + k) % np]);
function spaceSig(s) { const o = {}; for (const id in s.spaces) { const sp = s.spaces[id]; o[id] = { g: sp.goods || null, r: sp.round || 0, n: (sp.occ || []).length }; } return o; }
// ---------- (N) nombres / humano
function names(np, cards, seed) {
  ctx = `N np${np} cards${cards} seed${seed}`;
  const A = mk(np, cards, seed, { names: NAMES.slice(0, np) }), B = mk(np, cards, seed, { names: ['z', 'y', 'x', 'w', 'v', 'u'].slice(0, np), human: true });
  let steps = 0;
  while (A.pending && !A.over && steps++ < 12000) { const i = ri(A.pending.options.length); if (!B.pending || J(A.pending.options.map(idOf)) !== J(B.pending.options.map(idOf))) { chk('N-opciones', false, steps); return; } E.choose(A, i); E.choose(B, i); }
  chk('N-estado-igual', J(strip(A)) === J(strip(B)), 'estado distinto salvo nombre/humano'); chk('N-puntos', J(A.result && A.result.rows.map(r => r.total)) === J(B.result && B.result.rows.map(r => r.total)));
}
// ---------- (S) semilla
function seeds(np, cards, seed) {
  ctx = `S np${np} cards${cards} seed${seed}`;
  const run = (sd, picks) => { const G = mk(np, cards, sd); const rec = []; let st = 0; while (G.pending && !G.over && st++ < 12000) { const n = G.pending.options.length; const i = picks ? Math.min(picks[rec.length] === undefined ? 0 : picks[rec.length], n - 1) : ri(n); rec.push(i); E.choose(G, i); } return { G, rec }; };
  const a = run(seed, null), b = run(seed, a.rec);
  chk('S-misma-semilla', J(strip(a.G)) === J(strip(b.G)), 'mismo seed y decisiones, distinto estado');
  const c = mk(np, cards, seed + 1), d = mk(np, cards, seed), e = mk(np, cards, seed + 12345);
  const ord = s => J(Object.keys(s.spaces).filter(k => s.spaces[k].round).map(k => [k, s.spaces[k].round]).sort((p, q) => p[1] - q[1])), hands = s => J(s.players.map(p => p.hand));
  chk('S-misma-semilla-inicio', ord(d) === ord(mk(np, cards, seed)) && hands(d) === hands(mk(np, cards, seed)), 0);
  if (np > 1 || true) chk('S-semilla-actua', ord(c) !== ord(d) || ord(e) !== ord(d) || (cards && (hands(c) !== hands(d) || hands(e) !== hands(d))), 'semillas distintas, mismo inicio');
}
// ---------- (P) permutación de opciones
function permute(np, cards, seed) {
  ctx = `P np${np} cards${cards} seed${seed}`; const A = mk(np, cards, seed); let steps = 0;
  while (A.pending && !A.over && steps++ < 12000) {
    const pd = A.pending, L = pd.options.length; if (L > 1 && pd.kind !== 'notice' && steps % 5 === 0) {
      const ids = pd.options.map(idOf); if (new Set(ids).size === ids.length) {   // ids únicos
        const i = ri(L); const want = ids[i]; const A1 = clone(A), A2 = clone(A);
        const perm = ids.map((_, j) => j); for (let j = L - 1; j > 0; j--) { const m = ri(j + 1);[perm[j], perm[m]] = [perm[m], perm[j]]; }
        A2.pending.options = perm.map(j => A2.pending.options[j]);
        E.choose(A1, i); E.choose(A2, A2.pending.options.findIndex(o => idOf(o) === want));
        if (MUT === 'posdep') { /* no-op: la mutación actúa en el motor */ }
        chk('P-orden-opciones', J(strip(A1)) === J(strip(A2)), { kind: pd.kind, id: want, L });
      }
    }
    E.choose(A, ri(pd.options.length));
  }
}
const E2 = require('../src/engine.js'); // tras las mutaciones
let count = 0;
for (let r = 0; r < N; r++) {
  const np = 2 + (r % 5), cards = (r >> 1) % 2 === 0, seed = (x0 = (x0 * 1664525 + 1013904223) >>> 0);
  for (let k = 1; k < np; k++) rotation(np, cards, seed, k);
  names(np, cards, seed); permute(np, cards, seed); seeds(1 + (r % 6), cards, seed); count++;
}
console.log(`  ${count} bloques (rotaciones de todos los asientos, nombres, semillas, permutación de opciones)`);
console.log(viol ? `VIOLACIONES: ${viol} · comprobaciones: ${checks}` : `SIN VIOLACIONES · comprobaciones: ${checks}`); process.exit(viol ? 1 : 0);
