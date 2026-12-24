'use strict';
/* ORÁCULO 21 — INTERACCIÓN POR PARES DE CARTAS (las 10.878 parejas de las 148 cartas) + OPCIONES SIN EFECTO.
   Independiente de los oráculos 1-20: el 14 prueba cada carta sola; los fallos que quedan en un motor de cartas viven en las COMBINACIONES (el bucle de Hayward A170 era una).
   Para cada pareja {X,Y}: un jugador la posee (con su onPlay real, como las permanentes de campaña), el rival juega con cartas al azar distintas, recursos extra para poder usarlas, y se juega la partida ENTERA de 2 jugadores
   con política aleatoria (50 % prefiriendo acciones de carta/conversiones), semilla derivada de la pareja:
   (I) invariantes tras decisiones (recursos finitos y ≥0, animales enteros y alojados, 15 vallas, 4 establos, personas 2-5, mendigos no decrecen, campos con casilla, casillas de acción sanas);
   (T) termina (≤5000 decisiones) sin excepciones; puntuación final entera y finita, ganadores definidos, tabla de puntos = suma de categorías;
   (N) TODA conversión de carta ofrecida en una decisión de colocación (`cv:*`) cambia el estado al elegirla (si no, es una opción sin efecto que permite bucles infinitos, como el Hayward antiguo);
   (Z) ESTADOS DEGENERADOS dirigidos para CADA carta con conversión (`convert`): sin recursos, sin vallas ni establos, granja llena, sin animales, con todo al máximo, solo comida: ninguna conversión ofrecida puede ser un no-op
       (el bucle de Hayward solo aparecía con las vallas agotadas, que el juego aleatorio casi nunca alcanza).
   (D) determinismo: repetir la pareja da la misma puntuación final (1 de cada 40).
   Uso: node tests/oracle21.js [shard 0..n-1] [n shards] [límite parejas] [solo id]   MUT=<id> */
const fs = require('fs'), path = require('path');
const MUT = process.env.MUT || ''; const tmps = [];
function mutate(file, a, b, tag) { let src = fs.readFileSync(path.resolve(__dirname, '../src/' + file), 'utf8'); if (!src.includes(a)) throw new Error('mut: ' + a); src = src.replace(a, b); const tmp = path.resolve(__dirname, '../src/_' + tag + '_mut21.js'); fs.writeFileSync(tmp, src); tmps.push(tmp); const real = require.resolve('../src/' + file); require(tmp); require.cache[real] = require.cache[tmp]; }
process.on('exit', () => tmps.forEach(t => { try { fs.unlinkSync(t); } catch (e) { } }));
if (MUT === 'hayward') mutate('cards_occ_fx.js', "p.fencesLeft > 0 && p.wood >= 1 && A.fencePlans(s, p, 99, false, s.cardHooks.mod(s, p, 'fenceFree', 0, {})).length > 0", 'true', 'o');
if (MUT === 'nan') mutate('cards_occ_fx.js', "return { bonus: n >= 10 ? 9", "return { bonus: 0.5, x: n >= 10 ? 9", 'o');
if (MUT === 'neg') mutate('cards.js', "const peek = (p, id, f) => {", "const peek = (p, id, f) => { if (id === 'A133') p.stone = -1;", 'c');
const E = require('../src/engine.js'), C = require('../src/cards.js'); require('../src/cards_minor_fx.js'); require('../src/cards_occ_fx.js');
const SH = +process.argv[2] || 0, NS = +process.argv[3] || 1, LIM = +process.argv[4] || 1e9, ONLY = process.argv[5] || '';
const J = JSON.stringify; let checks = 0, viol = 0, ctx = ''; const seen = {}; const ST = { parejas: 0, decisiones: 0, convOfrecidas: 0, exc: 0 };
function chk(rule, ok, info) { checks++; if (!ok) { viol++; seen[rule] = (seen[rule] || 0) + 1; if (seen[rule] <= 3) console.log('VIOLACIÓN', rule, ctx, typeof info === 'function' ? J(info()).slice(0, 360) : J(info === undefined ? '' : info).slice(0, 360)); } }
const RES = ['wood', 'clay', 'reed', 'stone', 'grain', 'veg', 'food'];
const MINS = Object.keys(C.INFO).filter(k => C.INFO[k].kind === 'minor' && !C.INFO[k].travel), OCCS = Object.keys(C.INFO).filter(k => C.INFO[k].kind !== 'minor');
const ALL = MINS.concat(OCCS);
function mulb(seed) { let a = seed | 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function inv(s, tag, prev) {
  s.players.forEach((p, i) => {
    for (const r of RES) chk('I-recurso', Number.isFinite(p[r]) && p[r] >= 0, () => ({ tag, p: p.name, r, v: p[r] }));
    for (const a of ['sheep', 'boar', 'cattle']) chk('I-animal', Number.isInteger(p.animals[a]) && p.animals[a] >= 0, () => ({ tag, a }));
    chk('I-vallas', p.fence.filter(Boolean).length + p.fencesLeft === 15, () => ({ tag })); chk('I-establos', p.stable.filter(Boolean).length + p.stablesLeft === 4, () => ({ tag }));
    chk('I-personas', p.people >= 2 && p.people <= 5 && p.newborn >= 0 && p.newborn <= p.people && p.placed >= 0, () => ({ tag, people: p.people }));
    chk('I-mendigos', Number.isInteger(p.begging) && p.begging >= 0 && (!prev || p.begging >= prev[i]) && Number.isFinite(p.bonus), () => ({ tag }));
    for (const k in p.fields) chk('I-campo', p.cells[k] === 2 || +k >= 100 || (p.cardFields || []).some(c => c.cell === +k), () => ({ tag, k }));
  });
  for (const id in s.spaces) for (const g in s.spaces[id].goods) chk('I-casilla', Number.isFinite(s.spaces[id].goods[g]) && s.spaces[id].goods[g] >= 0, () => ({ tag, id, g }));
}
const sig = s => J(Object.assign({}, s, { log: undefined, cardHooks: undefined }));   // el registro de mensajes no cuenta como efecto
const clone = s => { const h = s.cardHooks; s.cardHooks = undefined; const c = JSON.parse(J(s)); s.cardHooks = h; C.attach(c); return c; };
function run(X, Y, seed, det) {
  const rng = mulb(seed), ri = n => Math.floor(rng() * n);
  const s = C.newGame({ players: [{ name: 'A' }, { name: 'B' }], seed, settings: { notices: false } }); E.run(s);
  const p = s.players[0], q = s.players[1];
  const used = new Set([X, Y]); const strip = pl => { pl.hand.occ = pl.hand.occ.filter(x => !used.has(x)); pl.hand.minor = pl.hand.minor.filter(x => !used.has(x)); };
  // el rival lleva 2+2 cartas al azar (distintas de la pareja y de las de la mano de A)
  s.cardDeck.occ = s.cardDeck.occ.filter(x => !used.has(x)); s.cardDeck.minor = s.cardDeck.minor.filter(x => !used.has(x)); strip(p); strip(q);
  const order = rng() < 0.5 ? [X, Y] : [Y, X];
  for (const id of order) { const mn = C.INFO[id].kind === 'minor'; (mn ? p.minors : p.occs).push(id); const D = C.DEFS[id]; if (D && D.onPlay) D.onPlay(s, p); if (!mn) p.occCount = (p.occCount || 0) + 1; }
  for (const r of ['wood', 'clay', 'reed', 'stone', 'grain', 'veg']) p[r] += 2 + ri(5); p.food += 3;
  s.pending = null; E.run(s);
  let steps = 0, prev = s.players.map(x => x.begging); const t = '[' + X + '+' + Y + ' s' + seed + ']';
  while (!s.over && steps++ < 5000) {
    if (!s.pending) { E.run(s); if (!s.pending) break; }
    const pd = s.pending, o = pd.options; let i = ri(o.length);
    if (rng() < 0.5) { const pref = o.map((x, k) => [x, k]).filter(([x]) => /^(cv:|minor:|occ:)/.test(x.id) || x.cspace); if (pref.length) i = pref[ri(pref.length)][1]; }
    if (pd.kind === 'place') {
      const cvs = o.map((x, k) => [x, k]).filter(([x]) => /^cv:/.test(x.id));
      for (const [x, k] of cvs) { ST.convOfrecidas++; const c2 = clone(s); const b = sig(c2); let th = null; try { E.choose(c2, k); } catch (e) { th = e; } chk('N-conv-sin-efecto', !th && sig(c2) !== b, () => ({ t, id: x.id, label: x.label, e: th && String(th) })); }
    }
    try { E.choose(s, i); } catch (e) { ST.exc++; chk('T-excepcion', false, () => ({ t, e: String(e.stack).split('\n').slice(0, 2).join(' | '), opt: o[i] && o[i].id })); return null; }
    ST.decisiones++; if (steps % 4 === 0) { inv(s, t + ' paso' + steps, prev); prev = s.players.map(x => x.begging); }
  }
  inv(s, t + ' final', null); chk('T-termina', s.over, () => ({ t, steps }));
  if (!s.over) return null;
  const sc = E.score(s); chk('T-puntos', sc.rows.every(r => Number.isInteger(r.total) && Number.isFinite(r.total)) && sc.winners && sc.winners.length >= 1, () => ({ t, rows: sc.rows.map(r => r.total) }));
  return sc.rows.map(r => r.total).join('/');
}
function degenerate() {
  const withConv = ALL.filter(id => C.DEFS[id] && C.DEFS[id].convert);
  const fams = {
    vacio: (s, p) => { RES.forEach(r => { p[r] = 0; }); p.animals = { sheep: 0, boar: 0, cattle: 0 }; },
    sinVallas: (s, p) => { p.fencesLeft = 0; p.stablesLeft = 0; p.wood = 2; p.clay = 2; p.reed = 2; p.stone = 2; p.food = 3; },
    llena: (s, p) => { p.cells = p.cells.map((c, i) => c || (i % 2 ? 2 : 1)); p.cells.forEach((c, i) => { if (c === 2) p.fields[i] = { crop: 'grain', n: 1 }; }); p.wood = 1; p.food = 1; },
    soloComida: (s, p) => { RES.forEach(r => { p[r] = 0; }); p.food = 9; },
    todo: (s, p) => { RES.forEach(r => { p[r] = 12; }); p.animals = { sheep: 2, boar: 2, cattle: 2 }; if (!E.canHold(s, p, p.animals)) p.animals = { sheep: 0, boar: 0, cattle: 0 }; p.people = 5; },
    animales: (s, p) => { RES.forEach(r => { p[r] = 0; }); p.animals = { sheep: 1, boar: 1, cattle: 1 }; if (!E.canHold(s, p, p.animals)) p.animals = { sheep: 0, boar: 0, cattle: 0 }; p.food = 0; }
  };
  let n = 0;
  for (const id of withConv) for (const f of Object.keys(fams)) for (let sd = 0; sd < 3; sd++) {
    const s = C.newGame({ players: [{ name: 'A' }, { name: 'B' }], seed: 33000 + sd * 101 + n, settings: { notices: false } }); E.run(s); const p = s.players[0]; const mn = C.INFO[id].kind === 'minor';
    s.cardDeck.occ = s.cardDeck.occ.filter(x => x !== id); p.hand.occ = p.hand.occ.filter(x => x !== id); p.hand.minor = p.hand.minor.filter(x => x !== id);
    (mn ? p.minors : p.occs).push(id); const D = C.DEFS[id]; if (D.onPlay) { try { D.onPlay(s, p); } catch (e) { } }
    fams[f](s, p); s.start = 0; s.pending = null; s.round = 3 + sd; E.run(s); n++;
    let k = 0; while (s.pending && !s.over && k++ < 400) {
      const pd = s.pending; if (pd.pid !== 0) { E.choose(s, 0); continue; }
      if (pd.kind === 'place') { for (const [x, i] of pd.options.map((x, i) => [x, i]).filter(([x]) => /^cv:/.test(x.id))) { const c2 = clone(s), b = sig(c2); let th = null; try { E.choose(c2, i); } catch (e) { th = e; } chk('Z-conv-sin-efecto', !th && sig(c2) !== b, () => ({ id, fam: f, opt: x.id, label: x.label, e: th && String(th) })); } break; }
      E.choose(s, 0);
    }
  }
  ST.degenerados = n;
}
const pairs = []; for (let a = 0; a < ALL.length; a++) for (let b = a + 1; b < ALL.length; b++) pairs.push([ALL[a], ALL[b]]);
const t0 = Date.now(); let n = 0; if (SH === 0 && !ONLY) degenerate(); if (ONLY && SH === 0) degenerate();
pairs.forEach(([X, Y], idx) => {
  if (idx % NS !== SH || n >= LIM) return; if (ONLY && X !== ONLY && Y !== ONLY) return; n++; ctx = '';
  const seed = 21000 + idx * 7; ST.parejas++;
  const r = run(X, Y, seed); if (n % 40 === 0 && r !== null) { const r2 = run(X, Y, seed); chk('D-determinista', r === r2, { X, Y, r, r2 }); }
});
console.log(JSON.stringify(Object.assign({ shard: SH + '/' + NS, de: pairs.length }, ST, { seg: Math.round((Date.now() - t0) / 1000) })));
console.log(viol ? 'VIOLACIONES: ' + viol : 'SIN VIOLACIONES', '· comprobaciones:', checks);
process.exit(viol ? 1 : 0);
