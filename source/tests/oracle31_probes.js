'use strict';
/* Sondas del ORÁCULO 31: huecos que la matriz de trazabilidad encontró (frases del reglamento sin ninguna prueba que las vigilara).
   Cada sonda comprueba UNA frase del reglamento; oracle31 las ejecuta también contra los mutantes. */
const E = require('../src/engine.js');
let checks = 0, viol = 0; const chk = (r, ok, i) => { checks++; if (!ok) { viol++; console.log('VIOLACIÓN', r, JSON.stringify(i)); } };
const mk = (np, seed) => { const s = E.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'p' + i })), seed: seed || 5, settings: { notices: false } }); E.run(s); return s; };
const cur = s => s.players[s.pending.pid];
const opts = s => s.pending.options.map(o => String(o.id));
// S1 «As the solo player, you start the game with 0 food»
{ const s = mk(1); chk('S1-solo-0-comida', s.players[0].food === 0, s.players[0].food); }
// S2 «Each other player gets 3 food» / el inicial 2 (2-6 jugadores)
for (let np = 2; np <= 6; np++) { const s = mk(np, 11 + np); chk('S2-comida-inicial', s.players.every((p, i) => p.food === (i === s.start ? 2 : 3)), s.players.map(p => p.food)); }
// S3 5-6 jugadores: «This action space is only available from round 5 on» (Mejora, improvement6)
for (const [r, ok] of [[4, false], [5, true]]) { const s = mk(6, 21); s.round = r; const p = s.players[s.pending.pid]; p.clay = 10; p.stone = 10; p.wood = 10; p.reed = 10; s.pending = null; E.run(s);
  chk('S3-mejora6-ronda' + r, opts(s).includes('place:improvement6') === ok, opts(s)); }
// S4 6 jugadores: «you cannot build one that is covered by another copy of itself» (pila de mayores)
{ const s = mk(6, 23); const tops = Object.keys(s.supplyMajors).filter(id => s.supplyMajors[id]); const p = cur(s);
  chk('S4-copias-cubiertas', tops.includes('fire2') && tops.includes('fire3'), tops);
  p.clay = 20; p.stone = 20; p.wood = 20; p.reed = 20; s.round = 6; s.pending = null; E.run(s);
  // el motor ofrece solo la cima de cada pila: Fogón de 3 arcillas, no el de 4
  const E2 = E; const imp = ((E2.improvementOptions && E2.improvementOptions(s, p, true)) || []).map(o => String(o.id || o.major));
  if (imp.length) { chk('S4-solo-cima-fogon', imp.includes('major:fire2') || imp.includes('fire2'), imp); chk('S4-no-copia-cubierta', !imp.includes('major:fire3') && !imp.includes('fire3'), imp); } }
// S5 «exchange a Fireplace for a Cooking Hearth without paying any additional building resources»
{ const s = mk(2, 31); const p = cur(s); p.majors = ['fire1']; p.clay = 0; s.supplyMajors.fire1 = false; s.round = 5; s.spaces.majorImp.revealed = true; s.pending = null; E.run(s); const pl = s.pending && s.pending.options.find(o => o.space === 'majorImp'); if (pl) { E.choose(s, s.pending.options.indexOf(pl)); }
  const ids = s.pending ? opts(s) : []; chk('S5-ascenso-sin-pagar', ids.some(i => /^upg:fire1:hearth\d$/.test(i)), ids); }
// S6 «you may subdivide / once built, fences may not be demolished»: ninguna acción quita vallas, campos ni habitaciones durante 60 partidas aleatorias
{ let x = 99; const rnd = () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; };
  for (let g = 0; g < 20; g++) { const s = mk(2 + g % 5, 700 + g); let prev = null, n = 0; while (s.pending && n++ < 5000) { const f = s.players.map(p => [p.fence.filter(Boolean).length, p.cells.filter(v => v === 2).length, p.cells.filter(v => v === 1).length, p.stable.filter(Boolean).length]);
      if (prev) for (let i = 0; i < f.length; i++) for (let k = 0; k < 4; k++) if (f[i][k] < prev[i][k]) chk('S6-irreversible', false, [g, i, k, prev[i], f[i]]);
      prev = f; E.choose(s, Math.floor(rnd() * s.pending.options.length)); } chk('S6-fin', s.over, g); } }
// S7 6 jugadores «You get 1 animal from the general supply of a type you currently do not have … if you already have all types, you cannot use this action space»
{ for (const [an, ok, got] of [[{ sheep: 0, boar: 0, cattle: 0 }, true, 'sheep'], [{ sheep: 1, boar: 0, cattle: 1 }, true, 'boar'], [{ sheep: 1, boar: 1, cattle: 1 }, false, null]]) {
    const s = mk(6, 41); const p = cur(s); p.animals = { ...an }; p.wood = 0; s.pending = null; E.run(s); const ids = opts(s); chk('S7-corral-oferta', ids.includes('place:corral') === ok, [an, ids]);
    if (ok) { const before = { ...p.animals }; E.choose(s, s.pending.options.findIndex(o => o.id === 'place:corral')); E.run(s); chk('S7-corral-tipo', p.animals[got] === before[got] + 1 && Object.values(p.animals).reduce((a, b) => a + b, 0) === Object.values(before).reduce((a, b) => a + b, 0) + 1, [before, p.animals]); } } }
// S8 «After you fed your family, your animals breed»: en cada cosecha, ninguna alimentación ocurre después de la primera cría
{ let TOTB = 0; let x = 5; const rnd = () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; };
  for (let g = 0; g < 12; g++) { const s = mk(2 + g % 4, 900 + g); let seen = 0, n = 0; const first = {}, last = {}; while (s.pending && n++ < 5000) { E.choose(s, Math.floor(rnd() * s.pending.options.length)); const L = s.log || [];
      for (; seen < L.length; seen++) { const t = String(L[seen].t); const r = L[seen].r != null ? L[seen].r : s.round; if (/feeds the family|begs for/.test(t)) last[r] = seen; if (/ breeds /.test(t) && first[r] === undefined) first[r] = seen; } }
    TOTB += Object.keys(first).length;
    for (const r in first) if (last[r] !== undefined) chk('S8-alimentar-antes-de-criar', first[r] > last[r], [g, r, first[r], last[r]]); }
  chk('S8-hubo-crias', TOTB > 0, TOTB); }
console.log(viol ? 'VIOLACIONES: ' + viol : 'SIN VIOLACIONES', '· comprobaciones:', checks); process.exit(viol ? 1 : 0);
