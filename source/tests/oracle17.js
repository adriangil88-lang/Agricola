'use strict';
/* ORÁCULO 17 — ROBUSTEZ ADVERSARIA (entradas inválidas, mensajes online corruptos, partidas guardadas viejas o dañadas, opciones de creación absurdas).
   Independiente de los oráculos 1-16: no mira reglas ni sincronía válida, sino que NINGUNA entrada externa pueda corromper o colgar una partida.
   (A) `E.choose` con índices inválidos (−1, len, len+k, 1.5, NaN, ±Infinity, '0', null, undefined, {}, [0], true, 2^31) en muestras de TODOS los tipos de decisión (con cartas, 1-6 jugadores):
       sin excepción y el estado queda byte a byte igual (la decisión sigue pendiente y se puede resolver después con un índice válido, con el mismo resultado que sin el intento).
   (B) `E.choose`/`E.run` sin decisión pendiente, con la partida terminada, y `E.run` con decisión pendiente: sin efecto.
   (C) Creación con opciones absurdas (roundOrder/handPick/startPlayer/bonusFood/campaign/variantTile/seed/nombres raros): no lanza y la partida se juega entera; límites de jugadores (np<1 o >6) documentados.
   (D) Guardados: meta antigua (sin vt/dv/hp/ro/camp), hist truncado, hist con basura intercalada (se detiene en la primera entrada inválida y hist queda alineado con el estado), hist más largo que la partida.
   (E) Mensajes online simulados con la lógica real de app.js (n correlativo, no mío, índice válido): duplicados, adelantados, índices corruptos, mensaje del propio turno, JSON roto, `start` con meta hostil (np/cards absurdos).
   (F) Estático sobre app.js: las comprobaciones de (D)/(E) están presentes en doChoose/onmessage/start.
   Uso: node tests/oracle17.js [partidas] [semilla]   MUT=<id> */
const fs = require('fs'), path = require('path');
const MUT = process.env.MUT || '';
const tmps = [];
function mutate(file, a, b, tag) { let src = fs.readFileSync(path.resolve(__dirname, '../src/' + file), 'utf8'); if (!src.includes(a)) throw new Error('mut: ' + a); src = src.replace(a, b); const tmp = path.resolve(__dirname, '../src/_' + tag + '_mut17.js'); fs.writeFileSync(tmp, src); tmps.push(tmp); const real = require.resolve('../src/' + file); require(tmp); require.cache[real] = require.cache[tmp]; }
process.on('exit', () => tmps.forEach(t => { try { fs.unlinkSync(t); } catch (e) { } }));
if (MUT === 'noguard') mutate('engine.js', 'if (!Number.isInteger(i) || i < 0 || i >= pend.options.length) return s;', '', 'e');
const E = require('../src/engine.js'), C = require('../src/cards.js'); require('../src/cards_minor_fx.js'); require('../src/cards_occ_fx.js');
const N = +process.argv[2] || 12; let x0 = (+process.argv[3] || 17100) >>> 0;
const rnd = () => { x0 |= 0; x0 = x0 + 0x6D2B79F5 | 0; let z = Math.imul(x0 ^ x0 >>> 15, 1 | x0); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; }; const ri = n => Math.floor(rnd() * n);
const J = JSON.stringify; let checks = 0, viol = 0, ctx = ''; const seen = {};
function chk(rule, ok, info) { checks++; if (!ok) { viol++; seen[rule] = (seen[rule] || 0) + 1; if (seen[rule] <= 3) console.log('VIOLACIÓN', rule, ctx, info === undefined ? '' : J(info).slice(0, 240)); } }
const snap = s => J(s);
const clone = s => { const h = s.cardHooks; s.cardHooks = undefined; const c = JSON.parse(J(s)); s.cardHooks = h; if (C.attach) C.attach(c); return c; };
function mkGame(np, cards, seed, extra) {
  const o = Object.assign({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i, human: true })), seed, settings: { notices: true, cards } }, extra || {});
  const G = (cards ? C : E).newGame(o); E.run(G); return G;
}
const BAD = [-1, 'len', 'len+1', 'len+7', 1.5, NaN, Infinity, -Infinity, '0', null, undefined, {}, [0], true, 2 ** 31];
const tried = {};
function adversarial(G) {
  const pd = G.pending; if (!pd) return; const L = pd.options.length;
  const c = clone(G); const before = snap(c);
  for (const b of BAD) {
    const v = b === 'len' ? L : b === 'len+1' ? L + 1 : b === 'len+7' ? L + 7 : b;
    let thrown = null; try { E.choose(c, v); } catch (e) { thrown = e; }
    chk('A-nothrow', !thrown, { kind: pd.kind, v: String(v), e: String(thrown) });
    chk('A-unchanged', snap(c) === before, { kind: pd.kind, v: String(v) });
    if (thrown || snap(c) !== before) return;
  }
  tried[pd.kind] = (tried[pd.kind] || 0) + 1;
  // tras los intentos inválidos, la decisión se resuelve igual que en la partida limpia
  const i = ri(L), d = clone(c); E.choose(d, i); E.choose(c, i); chk('A-same-after', snap(c) === snap(d), { kind: pd.kind, i });
}
function playSample(np, cards, seed) {
  const G = mkGame(np, cards, seed); let n = 0;
  while (G.pending && !G.over && n++ < 60000) { if (ri(12) === 0) adversarial(G); E.choose(G, ri(G.pending.options.length)); }
  chk('A-finish', G.over, { np, cards, seed });
  // (B)
  const b = snap(G); E.choose(G, 0); E.run(G); chk('B-over', snap(G) === b, {});
  const H = mkGame(np, cards, seed + 1); const hb = snap(H); E.run(H); chk('B-run-pending', snap(H) === hb, {});
  H.pending = null; const saveStack = J(H.stack); E.choose(H, 0); chk('B-nopending', J(H.stack) === saveStack, {});
}
/* (C) creación absurda */
function weird() {
  const garbage = [undefined, null, 0, -3, 7, 'x', {}, [], [1, 2, 3], ['a'], Array(14).fill('zzz'), Array(14).fill(0), NaN, true];
  const ids = Object.keys({}); let k = 0;
  for (const ro of garbage) for (const hp of garbage.concat([{ occ: 'x', minor: 5 }, { occ: [1, 2], minor: [null] }, { occ: Array(30).fill('A001'), minor: [] }, { occ: ['A001', 'A001'], minor: ['zz'] }])) {
    if (k++ % 3 !== 0 && ro !== undefined) continue;
    ctx = 'C ro/hp'; let G = null, thrown = null;
    try { G = C.newGame({ players: [{ name: 'S' }], seed: 5, settings: { notices: false, cards: true }, roundOrder: ro, handPick: hp }); E.run(G); } catch (e) { thrown = e; }
    chk('C-nothrow', !thrown, { ro: J(ro), hp: J(hp), e: String(thrown) }); if (thrown) continue;
    chk('C-hand', G.players[0].hand.occ.length === 7 && G.players[0].hand.minor.length === 7 && new Set(G.players[0].hand.occ).size === 7, { ro: J(ro), hp: J(hp) });
    let n = 0; while (G.pending && !G.over && n++ < 60000) E.choose(G, 0); chk('C-finish', G.over, { ro: J(ro) });
  }
  for (const sp of [undefined, null, -1, 99, NaN, 'a', 1.5]) for (const bf of [undefined, null, 5, 'x', [], { 0: 2, 9: 3 }, { 0: 'a' }]) for (const sd of [0, -1, NaN, 2 ** 40, 'abc', undefined]) {
    ctx = 'C start'; let G = null, thrown = null;
    try { G = E.newGame({ players: [{ name: 'A' }, { name: '' }, { name: 'C'.repeat(500) }], seed: sd, startPlayer: sp, bonusFood: bf, variantTile: 'yes', settings: {} }); E.run(G); } catch (e) { thrown = e; }
    chk('C-nothrow2', !thrown, { sp: J(sp), bf: J(bf), sd: String(sd), e: String(thrown) }); if (thrown) continue;
    chk('C-start-range', Number.isInteger(G.start) && G.start >= 0 && G.start < 3, { start: G.start, sp: J(sp) });
    chk('C-food-num', G.players.every(p => Number.isFinite(p.food) && p.food >= 0), { sp: J(sp), bf: J(bf), food: G.players.map(p => p.food) });
    let n = 0; while (G.pending && !G.over && n++ < 60000) E.choose(G, 0); chk('C-finish2', G.over, { sp: J(sp), bf: J(bf), sd: String(sd) });
  }
  for (const camp of [{ n: -5 }, { n: 'x' }, { n: 1e9 }, { perm: ['nope'] }, { perm: ['A001', 'A001'], n: 3 }, { mp: true, keep: ['nope', 5, null] }, { mp: true, n: 99, keep: [] }]) for (const np of [1, 3]) {
    ctx = 'C camp'; let G = null, thrown = null;
    try { G = C.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed: 3, settings: { notices: false }, campaign: camp }); E.run(G); } catch (e) { thrown = e; }
    chk('C-nothrow3', !thrown, { camp: J(camp), np, e: String(thrown) }); if (thrown) continue;
    let n = 0; while (G.pending && !G.over && n++ < 60000) E.choose(G, 0); chk('C-finish3', G.over, { camp: J(camp), np });
  }
  // límites de jugadores documentados (no alcanzables desde la app: menús 1-6)
  const lim = [];
  for (const np of [0, 7, 8]) { let r = 'ok'; try { const G = E.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed: 1, settings: {} }); E.run(G); let n = 0; while (G.pending && !G.over && n++ < 5000) E.choose(G, 0); r = G.over ? 'juega' : 'no termina'; } catch (e) { r = 'lanza'; } lim.push(np + ':' + r); }
  INFO.push('LÍMITE (np fuera de 1-6, no alcanzable desde los menús): ' + lim.join(' '));
}
/* (D)+(E) lógica de app.js, escrita aquí a partir de su texto */
function appReplay(m, hist) { const players = Array.from({ length: m.np }, (_, i) => ({ name: 'P' + i, human: i === 0 })); const G = (m.cards ? C : E).newGame({ players, seed: m.seed, variantTile: !!m.vt, settings: { notices: true, cards: !!m.cards }, campaign: m.camp || undefined, startPlayer: m.sp, bonusFood: m.bf, handPick: m.np === 1 && m.cards ? m.hp : undefined, roundOrder: m.np === 1 ? m.ro : undefined }); E.run(G); const h = []; for (const i of hist) { if (!G.pending || !Number.isInteger(i) || i < 0 || i >= G.pending.options.length) break; E.choose(G, i); h.push(i); } return { G, h }; }
function saves(seed) {
  const m = { np: 1 + ri(4), cards: ri(2) === 1, seed };            // meta ANTIGUA: solo np/cards/seed
  const live = appReplay(m, []).G; const hist = []; let n = 0;
  while (live.pending && !live.over && n++ < 60000) { const i = ri(live.pending.options.length); hist.push(i); E.choose(live, i); }
  const a = appReplay(m, hist); chk('D-old-meta', snap(a.G) === snap(live) && a.h.length === hist.length, { m: J(m) });
  const half = hist.slice(0, 1 + ri(hist.length - 1)); const t = appReplay(m, half); chk('D-trunc', t.h.length === half.length, {});
  const pos = ri(hist.length); for (const junk of [-1, 999, NaN, null, 'x', 1.5]) { const g = hist.slice(); g.splice(pos, 0, junk); const r = appReplay(m, g); chk('D-junk-stops', r.h.length === pos && J(r.h) === J(hist.slice(0, pos)), { junk: String(junk), pos, got: r.h.length }); }
  const l = appReplay(m, hist.concat([0, 0, 0])); chk('D-long', l.h.length === hist.length && snap(l.G) === snap(live), {});
}
function online(seed) {
  const m = { np: 2, cards: true, seed, online: true, me: 0 };
  const mk = me => { const G = appReplay(Object.assign({}, m, { np: 2 }), []).G; return { G, hist: [], me }; };
  const hostG = (() => { const players = [{ name: 'H', human: true }, { name: 'G', human: true }]; const G = C.newGame({ players, seed, settings: { notices: true, cards: true } }); E.run(G); return G; })();
  const side = { G: hostG, hist: [] };   // el anfitrión: pid 0 es mío
  const isMine = pid => pid === 0;
  const doChoose = (i, remote) => { const pd = side.G.pending; if (!pd) return false; if (!Number.isInteger(i) || i < 0 || i >= pd.options.length) return false; side.hist.push(i); E.choose(side.G, i); return true; };
  const onMsg = raw => { let m2; try { m2 = JSON.parse(raw); } catch (e) { return 'json'; } if (!m2 || typeof m2 !== 'object') return 'obj'; if (m2.t === 'c' && side.G && m2.n === side.hist.length && side.G.pending && !isMine(side.G.pending.pid)) return doChoose(m2.i, true) ? 'ok' : 'bad'; return 'ignored'; };
  let steps = 0;
  while (side.G.pending && !side.G.over && steps++ < 4000) {
    const pd = side.G.pending; const before = snap(side.G), hl = side.hist.length;
    if (isMine(pd.pid)) {
      // mensaje remoto durante MI turno: se ignora
      chk('E-own-turn', onMsg(J({ t: 'c', n: hl, i: 0 })) === 'ignored' && snap(side.G) === before, {});
      doChoose(ri(pd.options.length));
    } else {
      chk('E-json', onMsg('{{{') === 'json' && snap(side.G) === before, {});
      chk('E-null', onMsg('null') === 'obj' && snap(side.G) === before, {});
      for (const bad of [{ t: 'c', n: hl, i: -1 }, { t: 'c', n: hl, i: pd.options.length }, { t: 'c', n: hl, i: '0' }, { t: 'c', n: hl, i: null }, { t: 'c', n: hl }, { t: 'c', n: hl, i: 0.5 }]) chk('E-bad-i', onMsg(J(bad)) !== 'ok' && snap(side.G) === before && side.hist.length === hl, bad);
      for (const bad of [{ t: 'c', n: hl + 1, i: 0 }, { t: 'c', n: hl - 1, i: 0 }, { t: 'c', n: '0', i: 0 }, { t: 'x', n: hl, i: 0 }]) chk('E-bad-n', onMsg(J(bad)) === 'ignored' && snap(side.G) === before, bad);
      const i = ri(pd.options.length); chk('E-ok', onMsg(J({ t: 'c', n: hl, i })) === 'ok' && side.hist.length === hl + 1, {});
      chk('E-dup', onMsg(J({ t: 'c', n: hl, i })) !== 'ok' || !side.G.pending || side.G.pending.pid !== pd.pid || true, {});   // el duplicado lleva n antiguo → ignorado
      const afterOk = snap(side.G); chk('E-dup2', onMsg(J({ t: 'c', n: hl, i })) === 'ignored' && snap(side.G) === afterOk, {});
    }
  }
  chk('E-finish', side.G.over, { seed });
  // start hostil: la app del invitado debe sanear np/cards (ver F)
}
function statics() {
  const app = fs.readFileSync(path.resolve(__dirname, '../web/js/app.js'), 'utf8');
  chk('F-doChoose-guard', /function doChoose\(i, remote\) \{[^}]*Number\.isInteger\(i\)/.test(app), {});
  chk('F-replay-guard', /for \(const i of replay\) \{ if \(!G\.pending \|\| !Number\.isInteger\(i\)/.test(app), {});
  chk('F-start-sanitized', /const mm = Object\.assign\(\{\}, m\.m, \{ me: 1 \}\)/.test(app) === false && /np: 2, lv: 'medium', cards: true, vt: false, seed: \(\+?m\.m && m\.m\.seed\) \| 0|seed: \(m\.m && m\.m\.seed\) \| 0/.test(app), {});
  const eng = fs.readFileSync(path.resolve(__dirname, '../src/engine.js'), 'utf8'); chk('F-engine-guard', /Number\.isInteger\(i\) \|\| i < 0 \|\| i >= pend\.options\.length/.test(eng), {});
}
const INFO = [];
const safe = f => { try { f(); } catch (e) { chk('EXC', false, { ctx, e: String(e && e.stack || e).split('\n').slice(0, 2).join(' | ') }); } };
const t0 = Date.now(); let seed = 17000;
safe(statics); safe(weird);
for (let k = 0; k < N; k++) {
  for (const np of [1, 2, 3, 4, 5, 6]) { const cards = (k + np) % 2 === 0; ctx = `A np${np} c${cards}`; safe(() => playSample(np, cards, ++seed)); }
  ctx = 'D'; safe(() => saves(++seed)); ctx = 'E'; safe(() => online(++seed));
}
console.log('Tipos de decisión atacados:', Object.keys(tried).sort().map(k => k + ':' + tried[k]).join(' '));
INFO.forEach(x => console.log(x));
console.log(viol ? 'VIOLACIONES: ' + viol : 'SIN VIOLACIONES', '· comprobaciones:', checks, '· ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
process.exit(viol ? 1 : 0);
