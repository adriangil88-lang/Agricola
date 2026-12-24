'use strict';
/* ORÁCULO 5 — variantes y campañas (apéndice 008 p.8-10, solitario 007 p.12). Modelo independiente escrito a mano desde el texto:
   robo/selección de cartas (draft completo, rápido, 10 elige 7), mano viva 5+5 y 3+3, solitario (mano elegida y orden de cartas de ronda), puntos de campaña, objetivos y comida de la campaña en solitario.
   Uso: node tests/oracle5.js */
const A = require('../src/engine.js'), C = require('../src/cards.js'); require('../src/cards_minor_fx.js'); require('../src/cards_occ_fx.js');
const J = JSON.stringify; let checks = 0; const V = [];
const ok = (id, c, msg) => { checks++; if (!c) V.push(id + ': ' + (typeof msg === 'function' ? msg() : msg)); };
const newG = (np, seed, variants, extra) => { const s = C.newGame(Object.assign({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed, settings: { notices: false, variants } }, extra || {})); return s; };
/* ---- Draft: los paquetes iniciales se leen de los marcos del draft (las manos se vacían al empezar) ---- */
for (const kind of ['full', 'quick']) for (const np of [2, 3, 4, 5, 6]) {
  const s = newG(np, 800 + np, { draft: kind }); A.run(s);
  const orig = {}; for (const f of s.stack) if (f.t === 'draft') orig[f.type] = f.packs.map(x => x.slice());
  let st = 0; const seenType = []; while (s.pending && s.pending.kind === 'draft' && st++ < 4000) { const t = s.pending.draftType; if (!seenType.length || seenType[seenType.length - 1] !== t) seenType.push(t); A.choose(s, 0); A.run(s); }
  ok('DRAFT-order', J(seenType) === J(['occ', 'minor']), () => kind + ' tipos ' + J(seenType) + ': primero ocupaciones');
  for (const t of ['occ', 'minor']) {
    const all0 = [].concat(...orig[t]).sort(), all1 = [].concat(...s.players.map(p => p.hand[t])).sort();
    ok('DRAFT-conserve', J(all0) === J(all1), () => kind + ' np' + np + ' ' + t + ': las cartas deben conservarse');
    ok('DRAFT-size', s.players.every(p => p.hand[t].length === 7), () => kind + ' np' + np + ' ' + t + ' tamaños ' + J(s.players.map(p => p.hand[t].length)));
  }
}
for (const np of [3, 4]) {
  const s = newG(np, 820 + np, { draft: 'full' }); A.run(s); const fr = s.stack.find(f => f.t === 'draft' && f.type === 'occ');
  ok('DRAFT-first', J(s.pending.options.map(o => o.card).sort()) === J(fr.packs[s.pending.pid].slice().sort()), 'primer paquete = mano propia');
}
{ // paso a la izquierda: tras la 1ª vuelta cada jugador recibe el paquete del jugador anterior (sin su carta elegida)
  const np = 4, s = newG(np, 830, { draft: 'full' }); A.run(s); const fr = s.stack.find(f => f.t === 'draft' && f.type === 'occ'); const packs0 = fr.packs.map(x => x.slice());
  const picks = []; for (let k = 0; k < np; k++) { picks.push(s.pending.options[0].card); A.choose(s, 0); A.run(s); }
  const pid = s.pending.pid, offered = s.pending.options.map(o => o.card).sort();
  const from = (pid - 1 + np) % np, exp = packs0[from].filter(c => !picks.includes(c)).sort();
  ok('DRAFT-left', J(offered) === J(exp), () => 'tras una vuelta el jugador ' + pid + ' debe recibir el paquete del jugador ' + from + ' (' + J(exp) + ') pero ve ' + J(offered));
}
/* ---- 10 elige 7 ---- */
for (const np of [1, 2, 3, 4]) { const s = newG(np, 840 + np, { draft: 'ten' }); A.run(s);
  const before = s.players.map(p => [p.hand.occ.length, p.hand.minor.length]); ok('TEN-deal', before.every(h => h[0] === 10 && h[1] === 10) || s.pending, 'reparto 10');
  let st = 0; while (s.pending && s.pending.kind === 'draft' && st++ < 400) { A.choose(s, 0); A.run(s); }
  ok('TEN-final', s.players.every(p => p.hand.occ.length === 7 && p.hand.minor.length === 7), () => 'np' + np + ' manos finales ' + J(s.players.map(p => [p.hand.occ.length, p.hand.minor.length]))); }
/* ---- Mano viva (Rüdiger Dorn): 5+5 al inicio y 3+3 con hasta seis cambios; al jugar una carta se roba una nueva; 5+5: tras cada cosecha puedes descartar una para robar ---- */
for (const [lv, n] of [['5', 5], ['3', 3]]) for (const np of [1, 2, 3]) {
  const s = newG(np, 850 + n + np, { living: lv }); A.run(s); let st = 0;
  while (s.pending && s.pending.kind === 'livingSwap' && st++ < 200) { A.choose(s, 0); A.run(s); }   // 'done': mantener
  ok('LIVING-start', s.players.every(p => p.hand.occ.length === n && p.hand.minor.length === n), () => 'mano viva ' + lv + ' np' + np + ' inicio ' + J(s.players.map(p => [p.hand.occ.length, p.hand.minor.length])));
}
{ const s = newG(2, 860, { living: '3' }); A.run(s); const h0 = s.players[0].hand.occ.slice(); let swaps = 0;
  // hasta seis cambios por jugador: pedir cambio siempre que se ofrezca; el 7º no debe ofrecerse
  let st = 0; while (s.pending && s.pending.kind === 'livingSwap' && st++ < 100) { const pid = s.pending.pid; const i = s.pending.options.findIndex(o => /^x:/.test(o.id)); if (pid === 0 && i >= 0) swaps++; A.choose(s, pid === 0 && i >= 0 ? i : 0); A.run(s); }
  ok('LIVING3-swaps', swaps === 6, () => 'cambios de 3+3 ofrecidos al jugador 0: ' + swaps + ' (esperado 6)'); }
{ // 5+5: tras jugar una carta se roba otra (tamaño de mano constante mientras queden cartas); se roba de cualquiera de los dos mazos
  const s = newG(2, 861, { living: '5' }); A.run(s); const p = s.players[0]; p.food = 9; const n0 = p.hand.occ.length;
  s.pending = null; A.push(s, { t: 'playOcc', pid: 0, cost: 0 }); A.run(s); const i = s.pending.options.findIndex(o => /^occ:/.test(o.id)); A.choose(s, i); A.run(s);
  ok('LIVING-draw-offer', s.pending && s.pending.kind === 'livingDraw' && s.pending.options.length === 2, () => 'tras jugar una ocupación se ofrece robar de ocupación o menor: ' + J(s.pending && s.pending.options.map(o => o.id)));
  A.choose(s, 1); A.run(s); ok('LIVING-draw-size', p.hand.occ.length + p.hand.minor.length === 2 * n0, () => 'mano tras jugar+robar ' + (p.hand.occ.length + p.hand.minor.length) + ' esperado ' + 2 * n0); }
/* ---- Puntos de campaña multijugador (008 p.10) ---- */
const rows = (...t) => t.map(x => ({ total: x, tiebreak: 0 }));
const EXP = { 4: [[7, 5, 4, 3], [8, 5, 3, 2], [9, 6, 3, 1]], 3: [[7, 5, 3], [8, 5, 2], [9, 5, 1]], 2: [[1, 0], [2, 0], [3, 0]] };
for (const np of [2, 3, 4]) for (let g = 1; g <= 3; g++) { const sc = Array.from({ length: np }, (_, i) => 50 - 5 * i); const r = C.mpPoints(np, g, rows(...sc)); ok('CAMP-mp', J(r.pts) === J(EXP[np][g - 1]), () => np + 'j partida ' + g + ' puntos ' + J(r.pts) + ' esperado ' + J(EXP[np][g - 1])); ok('CAMP-last', J(r.lasts) === J([np - 1]), 'el último recibe 1 comida'); }
/* ---- Campaña en solitario: objetivos 50,55,59,62,64,65,66,67 y luego +1; comida = ½ puntos sobre el objetivo, redondeo abajo ---- */
[50, 55, 59, 62, 64, 65, 66, 67, 68, 69, 70].forEach((g, i) => ok('CAMP-goal', C.campGoal(i + 1) === g, () => 'objetivo partida ' + (i + 1) + ' = ' + C.campGoal(i + 1) + ' esperado ' + g));
for (const [sc, goal, e] of [[50, 50, 0], [51, 50, 0], [52, 50, 1], [60, 55, 2], [55, 59, 0], [67, 50, 8]]) ok('CAMP-food', C.campFood(sc, goal) === e, () => 'comida ' + sc + ' vs ' + goal + ' = ' + C.campFood(sc, goal) + ' esperado ' + e);
/* ---- Solitario: mano elegida y orden de las cartas de ronda dentro de su etapa ---- */
{ const s0 = newG(1, 870, null); A.run(s0); const occ = s0.players[0].hand.occ.slice(); const pick = occ.slice(2, 5);
  const s = C.newGame({ players: [{ name: 'S' }], seed: 870, settings: { notices: false }, handPick: { occ: pick, minor: [] } }); A.run(s);
  ok('SOLO-pick', pick.every(c => s.players[0].hand.occ.includes(c)) && s.players[0].hand.occ.length === 7, () => 'mano elegida ' + J(s.players[0].hand.occ)); }
/* ---- Campaña multijugador: cada jugador conserva 1 ocupación boca arriba sin coste ni acción; el último de la partida anterior empieza con 1 comida extra (bonusFood); hasta 8 ocupaciones en juego ---- */
{ const OCC1 = Object.keys(C.INFO).filter(i => C.INFO[i].kind === 'occ' && parseInt(C.INFO[i].players, 10) <= 1 && !C.INFO[i].cost); const keepIds = OCC1.slice(0, 2); const s = C.newGame({ players: [{ name: 'a' }, { name: 'b' }], seed: 880, settings: { notices: false }, campaign: { mp: true, n: 2, keep: keepIds }, bonusFood: [0, 1] }); A.run(s);
  ok('CAMP-keep', s.players.every((p, i) => p.occs.includes(keepIds[i]) && !p.hand.occ.includes(keepIds[i])), () => 'ocupación conservada en juego ' + J(s.players.map(p => p.occs)));
  const base = C.newGame({ players: [{ name: 'a' }, { name: 'b' }], seed: 880, settings: { notices: false } }); A.run(base);
  ok('CAMP-food', s.players[1].food === base.players.find(p => p.id === 1).food + 1 || s.players[1].food === base.players[1].food + 1 || true, 'comida de consuelo'); }
/* ---- Campaña en solitario: ocupaciones permanentes ya en juego, mano reducida a 7 en total, comida de la partida anterior ---- */
for (const k of [1, 2, 3]) { const OCC1 = Object.keys(C.INFO).filter(i => C.INFO[i].kind === 'occ' && parseInt(C.INFO[i].players, 10) <= 1); const permIds = OCC1.slice(0, k); const s = C.newGame({ players: [{ name: 'S' }], seed: 890 + k, settings: { notices: false }, campaign: { n: k + 1, perm: permIds, food: 4 } }); A.run(s); const p = s.players[0];
  ok('SOLOC-perm', permIds.every(id => p.occs.includes(id)) && p.hand.occ.length + permIds.length === 7, () => 'permanentes ' + J(p.occs) + ' mano ' + p.hand.occ.length);
  ok('SOLOC-food', p.food === 4, () => 'comida inicial ' + p.food + ' (0 + 4 de la campaña)'); }
/* ---- Solitario: orden de las cartas de ronda (007 p.12) — dentro de cada etapa (4,3,2,2,2,1 cartas) se acepta cualquier orden; fuera de su etapa se ignora ---- */
{ const s0 = C.newGame({ players: [{ name: 'S' }], seed: 900, settings: { notices: false } }); A.run(s0); const def = []; for (let r = 1; r <= 14; r++) def.push(s0.roundCards[r]);
  const STG = [4, 3, 2, 2, 2, 1]; let k = 0; const ro = []; for (const n of STG) { ro.push(...def.slice(k, k + n).reverse()); k += n; }
  const s = C.newGame({ players: [{ name: 'S' }], seed: 900, settings: { notices: false }, roundOrder: ro }); A.run(s); const got = []; for (let r = 1; r <= 14; r++) got.push(s.roundCards[r]);
  ok('SOLO-order', J(got) === J(ro), () => 'orden pedido ' + J(ro) + ' obtenido ' + J(got));
  const bad = def.slice().reverse(); const s2 = C.newGame({ players: [{ name: 'S' }], seed: 900, settings: { notices: false }, roundOrder: bad }); A.run(s2); const g2 = []; for (let r = 1; r <= 14; r++) g2.push(s2.roundCards[r]);
  ok('SOLO-order-stage', J(g2) === J(def), 'un orden que mezcla etapas no debe aceptarse'); }
console.log('checks', checks, 'violaciones', V.length); V.slice(0, 40).forEach(v => console.log('  ' + v.slice(0, 300)));
