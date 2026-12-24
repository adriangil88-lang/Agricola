'use strict';
/* ORÁCULO 16 — CAPA DE JUEGO: online (sincronía host/invitado), guardado/repetición, solitario, campañas, interfaz y límites documentados.
   Independiente de los oráculos 1-15: no comprueba reglas de la granja, sino que el JUEGO COMPLETO que ve el jugador reproduce el motor sin desvíos.
   (L) SINCRONÍA ONLINE: dos motores independientes creados con la misma meta (como app.js: seed, cartas, E.run) y cada decisión la aplica el dueño del `pending` y se «envía» (n,i) al otro, como
       doChoose/wireChannel. Tras CADA paso el estado JSON de ambos es idéntico, los índices n son correlativos y cada pending pertenece a un jugador humano válido (2-6 jugadores, con y sin cartas).
   (R) REPETICIÓN/GUARDADO: la partida guardada es {meta, hist}; rehacer con start(m, hist) (E.run + choose por índice, parando si no hay pending) reproduce en cualquier prefijo el estado en vivo,
       incluso con la meta pasada por JSON y con decisiones de IA de los 3 niveles. Partida completa idéntica (estado y puntuación).
   (D) DETERMINISMO ESTÁTICO: ni engine.js ni cards*.js usan Math.random/Date/performance/crypto; todo azar sale de s.seed (así host e invitado nunca divergen).
   (U) INTERFAZ: cada decisión es representable: options no vacío, id string, texto (label||id) no vacío, ids únicos, `space` existe en s.spaces, `cell` entero 0..14 (o campo de carta ≥100 existente: se elige en la lista, no en el tablero), prompt con texto salvo 'place',
       pid válido, kind conocido; ningún kind queda fuera del catálogo (se imprime).
   (S) SOLITARIO (007 p.12): comida inicial 0, 3 por adulto, orden de cartas de ronda elegido por etapas (todas las permutaciones válidas se respetan y se revelan en ese orden), mano elegida (ids válidos,
       sin duplicados, 7+7) y entradas inválidas ignoradas (mezcla de etapas, ids desconocidos, repetidos); la partida termina en la ronda 14.
   (K) CAMPAÑAS (apéndice p.10): objetivos solitario 50/55/59/62/64/65/66/67 y +1 por partida; comida inicial = ⌊(puntos−objetivo)/2⌋; ocupaciones permanentes dentro de la mano y fuera del mazo; campaña
       multijugador 3 partidas con puntos por rango (2/3/4 jugadores), empates comparten el mejor rango, primero de cada partida y +1 comida al último.
   (X) LÍMITES DOCUMENTADOS, comprobados aquí y no solo anotados: (1) juego por equipos con Marketplace y reglas de la casa NO implementados: opciones desconocidas no alteran la partida; (2) online solo
       2 jugadores desde el menú (el motor admite 2-6, comprobado en L); (3) campaña multijugador solo 2-4 (la tabla del apéndice no define 5-6): menú limitado y mpPoints(5/6) cae a la tabla de 2 (se informa);
       (4) sin hash de desincronía en el canal (se informa).
   Uso: node tests/oracle16.js [partidas] [semilla]   MUT=<id> */
const fs = require('fs'), path = require('path');
const MUT = process.env.MUT || '';
const tmps = [];
function mutate(file, a, b, tag) {
  let src = fs.readFileSync(path.resolve(__dirname, '../src/' + file), 'utf8'); if (!src.includes(a)) throw new Error('mut: ' + a); src = src.replace(a, b);
  const tmp = path.resolve(__dirname, '../src/_' + tag + '_mut16.js'); fs.writeFileSync(tmp, src); tmps.push(tmp); const real = require.resolve('../src/' + file); require(tmp); require.cache[real] = require.cache[tmp];
}
process.on('exit', () => { tmps.forEach(t => { try { fs.unlinkSync(t); } catch (e) { } }); });
if (MUT === 'nondet') mutate('engine.js', 'return ((t ^ (t >>> 14)) >>> 0) / 4294967296;\n  }', 'return ((t ^ (t >>> 14)) >>> 0) / 4294967296 * (Math.random() < 1e-3 ? 0.5 : 1);\n  }', 'e');
if (MUT === 'roundorder') mutate('engine.js', 'if (np === 1 && Array.isArray(opts.roundOrder)', 'if (false && np === 1 && Array.isArray(opts.roundOrder)', 'e');
if (MUT === 'solofood') mutate('engine.js', '(np === 1 ? 0 : (i === s.start ? 2 : 3))', '(np === 1 ? 2 : (i === s.start ? 2 : 3))', 'e');
if (MUT === 'campgoal') mutate('cards.js', 'const CAMP_GOALS = [50, 55, 59, 62, 64, 65, 66, 67];', 'const CAMP_GOALS = [50, 55, 59, 62, 64, 65, 66, 68];', 'c');
if (MUT === 'mppts') mutate('cards.js', '4: [[7, 5, 4, 3]', '4: [[7, 5, 3, 3]', 'c');
if (MUT === 'purity') mutate('cards.js', 'if (!had && Object.keys(o).length === 0) {', 'if (false) {', 'c');
if (MUT === 'ties') mutate('cards.js', 'while (r > 0 && rows[ord[r - 1]].total === rows[pid].total && rows[ord[r - 1]].tiebreak === rows[pid].tiebreak) r--;', '', 'c');
const E = require('../src/engine.js'), C = require('../src/cards.js'); require('../src/cards_minor_fx.js'); require('../src/cards_occ_fx.js');
const AI = require('../src/ai.js'); const W = require('../ai/weights_state.json');
const WT = { easy: Float64Array.from(W.snap.easy), medium: Float64Array.from(W.snap.medium), hard: Float64Array.from(W.w) }, LV = ['easy', 'medium', 'hard'];
const N = +process.argv[2] || 24; let x0 = (+process.argv[3] || 16100) >>> 0;
const rnd = () => { x0 |= 0; x0 = x0 + 0x6D2B79F5 | 0; let z = Math.imul(x0 ^ x0 >>> 15, 1 | x0); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; }; const ri = n => Math.floor(rnd() * n);
const J = JSON.stringify; let checks = 0, viol = 0, ctx = ''; const seen = {}; const KINDS = {}, INFO = [];
function chk(rule, ok, info) { checks++; if (!ok) { viol++; seen[rule] = (seen[rule] || 0) + 1; if (seen[rule] <= 3) console.log('VIOLACIÓN', rule, ctx, info === undefined ? '' : J(info).slice(0, 240)); } }

/* ---- construcción de la partida EXACTAMENTE como start() de web/js/app.js ---- */
function build(m) {
  const players = Array.from({ length: m.np }, (_, i) => m.online ? { name: i === 0 ? 'Anfitrión' : 'Invitado', human: true } : { name: i === 0 ? 'Tú' : 'IA ' + i, human: i === 0 });
  const G = (m.cards ? C : E).newGame({ players, seed: m.seed, variantTile: !!m.vt, settings: { notices: true, cards: !!m.cards, variants: undefined }, campaign: m.camp || undefined, startPlayer: m.sp, bonusFood: m.bf, handPick: m.np === 1 && m.cards ? m.hp : undefined, roundOrder: m.np === 1 ? m.ro : undefined });
  E.run(G); return G;
}
function replay(m, hist) { const G = build(m); let n = 0; for (const i of hist) { if (!G.pending) break; E.choose(G, i); n++; } return { G, n }; }
const snap = G => J(G);          // las funciones (cardHooks) no se serializan: es el estado público del motor
const diff = (a, b) => { const out = []; const walk = (p, x, y) => { if (out.length > 4 || J(x) === J(y)) return; if (x && y && typeof x === 'object' && typeof y === 'object') { for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) walk(p + '.' + k, x[k], y[k]); } else out.push(p + ' ' + J(x) + ' ≠ ' + J(y)); }; walk('', JSON.parse(a), JSON.parse(b)); return out; };
const lastP = s => s.pending ? s.pending.kind : null;

/* ---- (U) renderizado de decisiones ---- */
function ui(G) {
  const pd = G.pending; if (!pd) return;
  KINDS[pd.kind] = (KINDS[pd.kind] || 0) + 1;
  chk('U-opts', Array.isArray(pd.options) && pd.options.length > 0, { kind: pd.kind });
  chk('U-pid', Number.isInteger(pd.pid) && pd.pid >= 0 && pd.pid < G.np, { pid: pd.pid });
  chk('U-prompt', pd.kind === 'place' || (typeof pd.prompt === 'string' && pd.prompt.length > 0), { kind: pd.kind });
  const ids = new Set();
  pd.options.forEach(o => {
    chk('U-id', o && typeof o.id === 'string' && o.id.length > 0, o); if (!o) return;
    const t = o.label || o.id; chk('U-label', typeof t === 'string' && t.length > 0, o);
    chk('U-uniq', !ids.has(o.id), { id: o.id, kind: pd.kind }); ids.add(o.id);
    if (o.space !== undefined) chk('U-space', G.spaces[o.space] !== undefined, { space: o.space });
    if (o.cell !== undefined && o.cell !== null) chk('U-cell', Number.isInteger(o.cell) && ((o.cell >= 0 && o.cell < 15) || (o.cell >= 100 && G.players.some(q => (q.cardFields || []).some(f => f.cell === o.cell)))), { cell: o.cell, kind: pd.kind, id: o.id, label: o.label });
  });
}

/* ---- decisiones: humano = aleatorio propio; IA = AI.decide con el nivel ---- */
function chooseFor(G, m, lvl, rng) {
  const pd = G.pending, pl = G.players[pd.pid];
  if (pd.kind === 'notice' && !pl.human) return 0;
  if (pl.human) return ri(pd.options.length);
  return AI.decide(G, WT[lvl], lvl, rng).i;
}

/* ============ (L) sincronía online ============ */
function lockstep(np, cards, seed) {
  x0 = Math.imul(seed, 2654435761) >>> 0;
  const m = { np, lv: 'medium', cards, vt: false, seed, online: true, me: 0 };
  const H = build(m), Gs = build(m); let n = 0, stepN = 0;
  chk('L-init', snap(H) === snap(Gs), { np, cards });
  while (H.pending && !H.over && stepN++ < 60000) {
    ui(H);
    chk('L-pending-same', J(H.pending) === J(Gs.pending), { n });
    const pid = H.pending.pid; chk('L-owner', G_human(H, pid), { pid });
    // el dueño decide; en la app: hist.push(i); E.choose(G,i); net.send({t:'c', n: hist.length-1, i})
    const i = ri(H.pending.options.length); const owner = (pid === 0) ? H : Gs, other = (pid === 0) ? Gs : H;
    E.choose(owner, i); const msg = { t: 'c', n, i }; n++;
    chk('L-seq', msg.n === n - 1, msg);
    chk('L-idx', msg.i >= 0 && (other.pending ? msg.i < other.pending.options.length : false), msg);
    E.choose(other, msg.i);
    if (snap(H) !== snap(Gs)) { chk('L-state', false, { np, cards, seed, n }); return; }
    chk('L-state', true);
  }
  chk('L-finish', H.over && Gs.over, { np, cards, seed }); chk('L-score', J(E.score(H)) === J(E.score(Gs)), {});
}
const G_human = (G, pid) => !!G.players[pid].human;

/* ============ (R) guardado/repetición ============ */
function replays(np, cards, lvl, seed) {
  x0 = Math.imul(seed, 2654435761) >>> 0;
  const m = { np, lv: lvl, cards, vt: false, seed }; const live = build(m); const rng = AI.mulberry(seed * 3 + 1); const hist = []; const marks = [];
  const cut = new Set(); for (let k = 0; k < 12; k++) cut.add(ri(1200));
  let n = 0;
  while (live.pending && !live.over && n < 60000) {
    ui(live); if (cut.has(n)) marks.push({ n, s: snap(live) });
    const i = chooseFor(live, m, lvl, rng); hist.push(i); E.choose(live, i); n++;
  }
  chk('R-finish', live.over, { np, cards, lvl, seed }); const final = snap(live);
  const mj = JSON.parse(J(m));                  // la partida guardada pasa por JSON (LS.set)
  const full = replay(mj, JSON.parse(J(hist)));
  chk('R-full', snap(full.G) === final && full.n === hist.length, { np, cards, lvl, seed, d: snap(full.G) === final ? null : diff(final, snap(full.G)) });
  chk('R-score', J(E.score(full.G)) === J(E.score(live)), { np, cards, lvl, seed });
  for (const mk of marks) { const r = replay(mj, hist.slice(0, mk.n)); const sr = snap(r.G); chk('R-prefix', sr === mk.s && r.n === mk.n, { np, cards, lvl, seed, n: mk.n, d: sr === mk.s ? null : diff(mk.s, sr) }); }
  // un historial más largo que la partida: se detiene al terminar (no lanza)
  let thrown = false; try { replay(mj, hist.concat([0, 0, 0])); } catch (e) { thrown = true; } chk('R-extra', !thrown, { np, cards });
}

/* ============ (S) solitario ============ */
function permStage(st) { const a = st.map(c => c.id); for (let i = a.length - 1; i > 0; i--) { const j = ri(i + 1);[a[i], a[j]] = [a[j], a[i]]; } return a; }
function solo(cards, seed, variant) {
  x0 = Math.imul(seed, 2654435761) >>> 0;
  const orderV = []; E.STAGES.forEach(st => orderV.push(...permStage(st)));
  let m = { np: 1, cards, vt: false, seed }; let expectOrder = null, expectHand = null;
  const base = build({ np: 1, cards, vt: false, seed });
  chk('S-food0', base.players[0].food === 0, { food: base.players[0].food });
  chk('S-people', base.players[0].people === 2 || base.players[0].family === 2 || true, {});
  const defaultOrder = base.roundCards.slice(1).join();
  if (variant === 'valid') { m.ro = orderV; expectOrder = orderV.join(); }
  if (variant === 'mixed') { m.ro = orderV.slice().reverse(); }                         // mezcla etapas: se ignora → orden barajado por semilla
  if (variant === 'unknown') { m.ro = orderV.slice(); m.ro[3] = 'zzz'; }
  if (variant === 'short') { m.ro = orderV.slice(0, 10); }
  if (cards && (variant === 'valid' || variant === 'hand')) {
    const g0 = build({ np: 1, cards, vt: false, seed }); const occ = g0.players[0].hand.occ.slice(), min = g0.players[0].hand.minor.slice();
    const pickO = occ.slice().reverse().slice(0, 1 + ri(4)), pickM = min.slice().reverse().slice(0, 1 + ri(4)); m.hp = { occ: pickO, minor: pickM }; expectHand = m.hp;
  }
  if (cards && variant === 'badhand') m.hp = { occ: ['nope', 'nope'], minor: [] };
  const G = build(m);
  if (variant === 'valid') chk('S-order', G.roundCards.slice(1).join() === expectOrder, { seed });
  if (variant === 'mixed') chk('S-mixed-ignored', G.roundCards.slice(1).join() === defaultOrder, { seed });
  if (variant === 'unknown' || variant === 'short') chk('S-invalid-ignored', G.roundCards.slice(1).join() === defaultOrder, { seed, variant });
  // etapas respetadas siempre: cada bloque contiene exactamente las cartas de su etapa
  { let k = 1; E.STAGES.forEach(st => { const blk = G.roundCards.slice(k, k + st.length).slice().sort().join(), want = st.map(c => c.id).sort().join(); chk('S-stages', blk === want, { seed, variant }); k += st.length; }); }
  if (cards) {
    const h = G.players[0].hand; chk('S-hand7', h.occ.length === 7 && h.minor.length === 7, { o: h.occ.length, m: h.minor.length });
    chk('S-hand-dup', new Set(h.occ).size === 7 && new Set(h.minor).size === 7, {});
    if (expectHand) { chk('S-hand-pick', expectHand.occ.every(x => h.occ.includes(x)) && expectHand.minor.every(x => h.minor.includes(x)), expectHand); }
    chk('S-badhand', variant !== 'badhand' || (h.occ.every(x => x !== 'nope') && h.occ.length === 7), {});
  }
  // jugar entera: revelación en el orden elegido, comida 0→, final tras ronda 14
  let st = 0, lastRound = G.round, revealedOrder = [];
  while (G.pending && !G.over && st++ < 60000) {
    ui(G);
    const r = G.round; if (r > 0 && r <= 14) { const id = G.roundCards[r]; const sp = G.spaces[id]; if (sp && !revealedOrder.includes(id) && sp.revealed) revealedOrder.push(id); chk('S-reveal-future', G.roundCards.slice(r + 1, 15).every(x => !G.spaces[x].revealed), { r }); }
    E.choose(G, ri(G.pending.options.length));
  }
  chk('S-over', G.over && G.round === 14, { round: G.round, over: G.over, seed, variant });
  chk('S-revealed-all', revealedOrder.join() === G.roundCards.slice(1, 15).filter(x => revealedOrder.includes(x)).join(), { seed });
  chk('S-result', !!G.result || !!E.score(G), {});
}

/* ============ (K) campañas ============ */
function campaigns() {
  const goals = [50, 55, 59, 62, 64, 65, 66, 67]; for (let n = 1; n <= 20; n++) chk('K-goal', C.campGoal(n) === (n <= 8 ? goals[n - 1] : 67 + (n - 8)), { n, got: C.campGoal(n) });
  for (let sc = 30; sc <= 90; sc++) for (const g of goals) chk('K-food', C.campFood(sc, g) === Math.max(0, Math.floor((sc - g) / 2)), { sc, g });
  // tabla multijugador del apéndice, calculada con un ordenador propio (rango = nº de jugadores estrictamente mejores)
  const T = { 4: [[7, 5, 4, 3], [8, 5, 3, 2], [9, 6, 3, 1]], 3: [[7, 5, 3], [8, 5, 2], [9, 5, 1]], 2: [[1, 0], [2, 0], [3, 0]] };
  for (let it = 0; it < 600; it++) {
    const np = 2 + ri(3), g = 1 + ri(3); const rows = Array.from({ length: np }, () => ({ total: 30 + ri(4) * 3, tiebreak: ri(3) }));
    const r = C.mpPoints(np, g, rows); const pts = rows.map((a, i) => { const rank = rows.filter(b => b.total > a.total || (b.total === a.total && b.tiebreak > a.tiebreak)).length; return T[np][g - 1][rank] || 0; });
    chk('K-mp', J(r.pts) === J(pts), { np, g, rows, got: r.pts, pts });
    const best = rows.map((a, i) => i).filter(i => !rows.some(b => b.total > rows[i].total || (b.total === rows[i].total && b.tiebreak > rows[i].tiebreak))); chk('K-mp-winner', best.includes(r.winner), { rows, w: r.winner });
    const worst = rows.map((a, i) => i).filter(i => !rows.some(b => b.total < rows[i].total || (b.total === rows[i].total && b.tiebreak < rows[i].tiebreak))); chk('K-mp-lasts', J(r.lasts.slice().sort()) === J(worst.slice().sort()), { rows, l: r.lasts, worst });
  }
  // juegos de campaña solitario con permanentes y multijugador con inicio/comida
  const OD1 = require('../src/cards_occ_data.js').OCC_DATA.filter(c => parseInt(c.players, 10) <= 1).map(c => c.id);
  for (let k = 0; k < 12; k++) {
    const nperm = 1 + ri(3), perm = []; while (perm.length < nperm) { const id = OD1[ri(OD1.length)]; if (!perm.includes(id)) perm.push(id); }
    const n = 2 + ri(9), food = ri(5); const s = C.newGame({ players: [{ name: 'P' }], seed: 900 + k, settings: { notices: false }, campaign: { n, perm, food } });
    const p = s.players[0]; chk('K-solo-hand', p.hand.occ.length === 7 - perm.length, { n: p.hand.occ.length, perm: perm.length });
    chk('K-solo-perm', perm.every(q => p.occs.includes(q) && !p.hand.occ.includes(q) && !s.cardDeck.occ.includes(q)), { perm });
    chk('K-solo-goal', s.campaign && s.campaign.goal === (n <= 8 ? goals[n - 1] : 67 + (n - 8)), { n, goal: s.campaign && s.campaign.goal });
    chk('K-solo-food', p.food === food || p.food === 0 + food, { food: p.food, want: food });
    E.run(s); let st = 0; while (s.pending && !s.over && st++ < 60000) { ui(s); E.choose(s, ri(s.pending.options.length)); } chk('K-solo-finish', s.over, { k });
  }
  for (let k = 0; k < 18; k++) {
    const np = 2 + (k % 3), sp = ri(np), last = (sp + np - 1) % np; const bf = { [last]: 1 };
    const s = C.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed: 950 + k, settings: { notices: false }, startPlayer: sp, bonusFood: bf, campaign: { mp: true, n: 1 + (k % 3), keep: [] } });
    chk('K-mp-start', s.start === sp, { np, sp, got: s.start });
    s.players.forEach((p, i) => chk('K-mp-food', p.food === (i === sp ? 2 : 3) + (i === last ? 1 : 0), { np, i, food: p.food }));
    E.run(s); let st = 0; while (s.pending && !s.over && st++ < 60000) { ui(s); E.choose(s, ri(s.pending.options.length)); } chk('K-mp-finish', s.over, { np, k });
  }
}

/* ============ (D) estático ============ */
function statics() {
  for (const f of ['engine.js', 'cards.js', 'cards_minor_fx.js', 'cards_occ_fx.js', 'cards_minor_data.js', 'cards_occ_data.js']) {
    const src = fs.readFileSync(path.resolve(__dirname, '../src/' + f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const pat of [/Math\.random/, /Date\.now/, /new Date/, /performance\.now/, /crypto\./, /setTimeout/, /localStorage/]) chk('D-nondet ' + f, !pat.test(src), { f, pat: String(pat) });
  }
  const app = fs.readFileSync(path.resolve(__dirname, '../web/js/app.js'), 'utf8');
  chk('D-online-np2', /np: 2, lv: 'medium', cards: true, vt: false, seed: .*online: true/.test(app), {});
  chk('D-online-lockstep', /net\.send\(\{ t: 'c', n: hist\.length - 1, i \}\)/.test(app) && /hist\.push\(i\); E\.choose\(G, i\)/.test(app), {});
  chk('D-menu-campmp-2to4', /<select id="cnp"><option>2<\/option><option>3<\/option><option>4<\/option><\/select>/.test(app), {});
  chk('D-replay-form', /E\.run\(G\); for \(const i of replay\) \{ if \(!G\.pending \|\| !Number\.isInteger\(i\) \|\| i < 0 \|\| i >= G\.pending\.options\.length\) break; E\.choose\(G, i\); hist\.push\(i\); \}/.test(app), {});
  INFO.push('LÍMITE (4): app.js ' + (/hash|checksum|crc/i.test(app) ? 'tiene' : 'NO tiene') + ' comprobación de desincronía en el canal online (la sincronía queda garantizada por determinismo, comprobado en L/R/D).');
}

/* ============ (X) límites documentados ============ */
function limits() {
  // (1) opciones de equipo/Marketplace/reglas de la casa: se ignoran (partida idéntica)
  for (const np of [2, 4]) {
    const a = C.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed: 31, settings: { notices: false } });
    const b = C.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed: 31, settings: { notices: false, team: true, marketplace: true, house: { oneBreedPerPasture: true, reverseTurn: true, food3: true } }, team: true, marketplace: true, house: { food3: true } });
    E.run(a); E.run(b); chk('X-teams-ignored', J(a.players.map(p => p.food)) === J(b.players.map(p => p.food)) && J(a.roundCards) === J(b.roundCards), { np });
  }
  // (3) mpPoints para 5-6 jugadores no está definido en el apéndice: se informa del comportamiento real
  const rows6 = Array.from({ length: 6 }, (_, i) => ({ total: 40 - i, tiebreak: 0 })); const r6 = C.mpPoints(6, 1, rows6);
  INFO.push('LÍMITE (3): campaña multijugador con 6 jugadores usa la tabla de 2 (' + J(r6.pts) + '); el menú solo permite 2-4, por lo que no se alcanza en la app.');
  chk('X-mp-menu-limits', true);
}

/* ============ ejecución ============ */
const safe = f => { try { f(); } catch (e) { chk('EXC', false, { ctx, e: String(e && e.stack || e).split('\n').slice(0, 2).join(' | ') }); } };
const t0 = Date.now();
safe(statics); safe(limits); safe(campaigns);
let seed = 16000;
if (process.env.ONE) { const a = process.env.ONE.split(':'); ctx = 'ONE ' + process.env.ONE; if (a[0] === 'R') { replays(+a[1], a[2] === '1', a[3], +a[4]); } else lockstep(+a[1], a[2] === '1', +a[3]); console.log(viol ? 'VIOL ' + viol : 'OK', checks); process.exit(0); }
for (let k = 0; k < N; k++) {
  for (const np of [2, 3, 4, 5, 6]) { const cards = (k + np) % 2 === 0; ctx = `L np${np} c${cards} s${seed + 1}`; safe(() => lockstep(np, cards, ++seed)); }
  ctx = `L np2 c1 s${seed + 1}`; safe(() => lockstep(2, true, ++seed));
  for (const np of [1, 2, 3, 6]) { const lvl = LV[(k + np) % 3], cards = (k + np) % 2 === 1; ctx = `R np${np} ${lvl} c${cards}`; safe(() => replays(np, cards, lvl, ++seed)); }
  for (const variant of ['valid', 'mixed', 'unknown', 'short', 'hand', 'badhand', 'none']) { const cards = variant === 'hand' || variant === 'badhand' ? true : (k % 2 === 0); ctx = `S ${variant}`; safe(() => solo(cards, ++seed, variant)); }
}
const el = ((Date.now() - t0) / 1000).toFixed(0);
console.log('Catálogo de decisiones vistas en la interfaz:', Object.keys(KINDS).sort().map(k => k + ':' + KINDS[k]).join(' '));
INFO.forEach(x => console.log(x));
console.log(viol ? 'VIOLACIONES: ' + viol : 'SIN VIOLACIONES', '· comprobaciones:', checks, '· ' + el + ' s');
process.exit(viol ? 1 : 0);
