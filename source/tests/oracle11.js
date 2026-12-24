'use strict';
/* ORÁCULO 11 — FLUJO DE PARTIDA (orden de turno, rondas, cosecha, fin de partida, bloqueos) con un MODELO DE TURNOS independiente, 1 a 6 jugadores, sin cartas.
   Reglamento 007 «Game flow»: 14 rondas en 6 etapas; cada ronda: 1) revelar la carta de ronda y reponer, 2) fase de trabajo: se juega por turnos desde el jugador inicial, una persona cada vez, saltando a quien no le quedan personas;
   3) volver a casa; 4) cosecha tras las rondas 4, 7, 9, 11, 13 y 14 (campos → alimentar → cría). Lugar de reunión: el jugador inicial pasa a ser el que lo usa para la RONDA SIGUIENTE (la actual no cambia);
   los recién nacidos no actúan esa ronda; un espacio ocupado/bloqueado no se ofrece; espacios enlazados (010 «Linked spaces»): usar uno bloquea el otro, que no cuenta como ocupado;
   fin tras la cosecha de la ronda 14, gana quien más puntos tenga; empate: más materiales de construcción; si persiste, comparten puesto.
   El modelo lleva su propia cuenta de personas restantes, del puntero de turno y del jugador inicial, y la contrasta con el motor en CADA decisión de una partida completa con decisiones aleatorias.
   Uso: node tests/oracle11.js <partidas> [semilla]    (MUT=harv|order|start|field|newborn|link|over|skip para mutaciones) */
const MUT = process.env.MUT || '';
const fs = require('fs'), path = require('path');
let E;
if (MUT) {
  let src = fs.readFileSync(path.resolve(__dirname, '../src/engine.js'), 'utf8'); const rep = (a, b) => { if (!src.includes(a)) throw new Error('mut: ' + a); src = src.replace(a, b); };
  if (MUT === 'harv') rep('const HARVESTS = [4, 7, 9, 11, 13, 14];', 'const HARVESTS = [4, 7, 9, 11, 12, 14];');
  if (MUT === 'order') rep('s.turn = (pid + 1) % s.np;          // after finishing frames, next player', 's.turn = s.np > 2 ? (pid + 2) % s.np : (pid + 1) % s.np;');
  if (MUT === 'start') rep('s.phase = \'work\'; s.turn = s.start; return;', 's.phase = \'work\'; s.turn = (s.start + 1) % s.np; return;');
  if (MUT === 'field') rep('fd.n -= take; p[fd.crop] += take;', 'fd.n -= take; p[fd.crop] += take + (fd.n === 0 ? 1 : 0);');
  if (MUT === 'newborn') rep('p.placed = 0; p.newborn = 0; p.flags.renoThisAction = false; p.homePeople = p.people;', 'p.placed = 0; p.flags.renoThisAction = false; p.homePeople = p.people;');
  if (MUT === 'link') rep('if (sp.link) s.spaces[sp.link].blocked = true;', '');
  if (MUT === 'over') rep("s.phase = s.round >= 14 ? finish(s) : 'prep';", "s.phase = s.round >= 13 ? finish(s) : 'prep';");
  if (MUT === 'skip') rep("log(s, p.name + ' cannot use any action space', p.id); p.placed++; s.turn = (s.turn + 1) % s.np; return;", "log(s, p.name + ' cannot use any action space', p.id); p.placed++; return;");
  const tmp = path.resolve(__dirname, '../src/_engine_mut11.js'); fs.writeFileSync(tmp, src); E = require(tmp); { const real = require.resolve('../src/engine.js'); require.cache[real] = require.cache[tmp]; } process.on('exit', () => { try { fs.unlinkSync(tmp); } catch (e) { } });
} else E = require('../src/engine.js');
const C = require('../src/cards.js');
const N = +process.argv[2] || 60; let seed = +process.argv[3] || 11100;
const J = JSON.stringify;
const V = {}, S = {}; let checks = 0, ctx = ''; const ST = { partidas: 0, decisiones: 0, rondas: 0, cosechas: 0, saltos: 0, bloqueados: 0, finales: 0 };
const ok = (id, c, msg) => { checks++; if (!c) { V[id] = (V[id] || 0) + 1; if (!S[id]) S[id] = ctx + ' ' + (typeof msg === 'function' ? msg() : msg); } };
let x0 = seed >>> 0; const rnd = () => { x0 |= 0; x0 = x0 + 0x6D2B79F5 | 0; let z = Math.imul(x0 ^ x0 >>> 15, 1 | x0); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
const ri = n => Math.floor(rnd() * n);
const HARVEST_R = [4, 7, 9, 11, 13, 14];
const LINKS = { lessons5a: 'copse5', copse5: 'lessons5a', lessons5b: 'modestWish', modestWish: 'lessons5b', houseBuilding: 'travelPl5', travelPl5: 'houseBuilding' };
// espacios que SIEMPRE se pueden usar si están libres (no dependen de la granja ni de cartas)
const ALWAYS = new Set(['meetingPlace', 'grainSeeds', 'vegSeeds', 'dayLaborer', 'forest', 'clayPit', 'reedBank', 'fishing', 'sheepMarket', 'pigMarket', 'cattleMarket', 'westQuarry', 'eastQuarry', 'grove', 'hollow', 'copse', 'travelingPlayers', 'copse5', 'travelPl5', 'riverbank', 'grove5', 'hollow5', 'resMarket3', 'resMarket4', 'resMarket5', 'animalMarket']);
const RES = ['wood', 'clay', 'reed', 'stone', 'grain', 'veg', 'food'];

// Envolvemos FR.harvest para comprobar la FASE DE CAMPOS al instante (antes de alimentar)
let HARV = null;
const origHarvest = E.FR.harvest;
E.FR.harvest = function (s, f) {
  if (f.step === 0) {
    const before = s.players.map(p => ({ fields: JSON.parse(JSON.stringify(p.fields)), grain: p.grain, veg: p.veg, food: p.food, people: p.people }));
    HARV && HARV.rounds.push(s.round);
    const r = origHarvest(s, f);
    s.players.forEach((p, i) => {
      let g = 0, v = 0; for (const k in before[i].fields) { const b = before[i].fields[k]; if (b.n > 0) { if (b.crop === 'grain') g++; else v++; ok('H-field-n', b.n - 1 === 0 ? p.fields[k] === undefined : (p.fields[k] && p.fields[k].n === b.n - 1 && p.fields[k].crop === b.crop), () => 'campo ' + k + ' tras cosecha ' + J(p.fields[k]) + ' vs n ' + (b.n - 1)); } else ok('H-field-same', J(p.fields[k]) === J(b), 'campo vacío cambia'); }
      ok('H-grain', p.grain === before[i].grain + g, () => 'cosecha de cereal ' + (p.grain - before[i].grain) + ' vs ' + g); ok('H-veg', p.veg === before[i].veg + v, () => 'cosecha de hortaliza ' + (p.veg - before[i].veg) + ' vs ' + v);
      ok('H-food-untouched', p.food === before[i].food, 'la fase de campos no toca la comida'); ok('H-people', p.people === before[i].people, 'personas cambian en la fase de campos');
    });
    return r;
  }
  return origHarvest(s, f);
};

function game(np) {
  const s = C.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed: 100 + ri(100000), settings: { notices: false } }); s.settings.cards = false; E.run(s);
  HARV = { rounds: [] }; ST.partidas++;
  const seen = new WeakSet(); s.log.forEach(e => seen.add(e));
  let mRound = 0, mStart = 0, nextStart = s.start, turn = 0, remaining = [], steps = 0, spaceTakers = {};
  ctx = '[partida np' + np + ']'; const growthMode = ri(2) === 0;
  const firstFrom = (t) => { for (let k = 0; k < np; k++) { const j = (t + k) % np; if (remaining[j] > 0) return j; } return -1; };
  const closeRound = () => { ok('F-round-complete', remaining.every(x => x <= 0), () => 'ronda ' + mRound + ' termina con personas sin colocar ' + J(remaining)); };
  const processLog = (upToRound) => {
    for (const e of s.log) { if (seen.has(e)) continue; seen.add(e);
      if (/cannot use any action space/.test(e.t) && e.r === mRound && (upToRound === undefined || e.r <= upToRound)) { ST.saltos++; const exp = firstFrom(turn); ok('F-skip-turn', exp === e.p, () => 'salto de turno de ' + e.p + ' pero le tocaba a ' + exp); remaining[e.p]--; turn = (e.p + 1) % np; } }
  };
  while (!s.over && steps++ < 8000) {
    if (!s.pending) { E.run(s); if (!s.pending) break; }
    const pend = s.pending; ST.decisiones++;
    if (pend.kind === 'place') {
      const r = s.round;
      if (r > mRound) { // nueva ronda
        processLog(mRound); if (mRound > 0) closeRound();
        ok('F-round-seq', r === mRound + 1, () => 'ronda ' + r + ' tras ' + mRound);
        mRound = r; ST.rondas++;
        const exp0 = HARVEST_R.includes(mRound - 1);
        if (mRound > 1) { ST.cosechas += exp0 ? 1 : 0; } if (mRound > 1) ok('F-harvest-before', HARV.rounds.includes(mRound - 1) === exp0, () => 'cosecha tras ronda ' + (mRound - 1) + ': ' + HARV.rounds.includes(mRound - 1) + ' vs ' + exp0);
        mStart = nextStart; turn = mStart; remaining = s.players.map(p => p.people);
        ok('F-start', s.start === mStart, () => 'jugador inicial ' + s.start + ' vs ' + mStart + ' en ronda ' + r);
        ok('F-reset', s.players.every(p => p.placed === 0 && p.newborn === 0 && p.homePeople === p.people), 'estado de ronda no reiniciado');
        ok('F-cleared', Object.values(s.spaces).every(q => !q.occ.length), 'casillas ocupadas al empezar la ronda');
        const rv = Object.values(s.spaces).filter(q => q.round); ok('F-reveal', rv.every(q => (q.round <= r) === !!q.revealed), () => 'cartas reveladas incorrectas en ronda ' + r);
        
      }
      processLog(); ctx = '[partida np' + np + ' ronda ' + r + ']';
      const exp = firstFrom(turn); ok('F-order', pend.pid === exp, () => 'turno de ' + pend.pid + ' pero el modelo dice ' + exp + ' (restantes ' + J(remaining) + ', puntero ' + turn + ')');
      const p = s.players[pend.pid];
      ok('F-people-left', remaining[pend.pid] > 0, 'jugador sin personas pendientes en turno');
      // coherencia del tablero
      const offered = new Set(pend.options.filter(o => o.space).map(o => o.space));
      for (const id in s.spaces) {
        const q = s.spaces[id], rev = !q.round || q.revealed, partner = LINKS[id] && s.spaces[LINKS[id]];
        const free = rev && !q.occ.length && !q.blocked && !(partner && partner.occ.length);
        ok('F-occ1', q.occ.length <= 1, () => id + ' con ' + q.occ.length + ' personas');
        if (offered.has(id)) ok('F-offered-free', free, () => id + ' ofrecida estando ocupada/bloqueada/oculta');
        else if (free && ALWAYS.has(id) && !(q.minRound && s.round < q.minRound)) ok('F-always', false, () => id + ' libre y siempre usable pero no se ofrece');
        if (partner && partner.occ.length) { ST.bloqueados++; ok('F-link', q.blocked && !q.occ.length, () => id + ' no queda bloqueada junto a ' + LINKS[id]); }
      }
      for (const q of s.players) {
        ok('F-people-max', q.people <= 5, 'más de 5 personas'); ok('F-goods', RES.every(x => q[x] >= 0) && ['sheep', 'boar', 'cattle'].every(a => q.animals[a] >= 0), 'bienes negativos');
        ok('F-stables', q.stable.filter(Boolean).length <= 4 && q.stablesLeft >= 0, 'más de 4 establos'); ok('F-fences', q.fence.filter(Boolean).length <= 15 && q.fencesLeft >= 0, 'más de 15 vallas');
        ok('F-home', q.homePeople === q.people - (q.people - q.homePeople) && q.placed <= q.homePeople + 1, 'personas colocadas');
      }
      // elegir: casi siempre una casilla
      const spaces = pend.options.map((o, i) => [o, i]).filter(([o]) => o.space);
      let pick; const wish = spaces.filter(([o]) => /Wish|wish|houseBuilding|farmExpansion/.test(o.space)); if (growthMode && wish.length && rnd() < 0.75) pick = wish[ri(wish.length)]; else if (spaces.length && rnd() < 0.9) pick = spaces[ri(spaces.length)]; else pick = [pend.options[0], 0];
      if (pick[0].space) { remaining[pend.pid]--; turn = (pend.pid + 1) % np; if (pick[0].space === 'meetingPlace') nextStart = pend.pid; }
      E.choose(s, pick[1]); E.run(s);
    } else { E.choose(s, ri(pend.options.length)); E.run(s); }
  }
  ok('F-ended', s.over, 'la partida no termina'); if (!s.over) return;
  processLog(); closeRound();
  ok('F-final-round', s.round === 14, () => 'la partida termina en la ronda ' + s.round); ok('F-harvests', J(HARV.rounds) === J(HARVEST_R), () => 'cosechas en ' + J(HARV.rounds) + ' vs ' + J(HARVEST_R));
  const res = s.result; ST.finales++;
  ok('F-result-rows', res.rows.length === np, 'filas de puntuación');
  const order = res.rows.map((r, i) => i).sort((a, b) => res.rows[b].total - res.rows[a].total || res.rows[b].tiebreak - res.rows[a].tiebreak);
  ok('F-ranking', J(order) === J(res.order) || J(order.map(i => [res.rows[i].total, res.rows[i].tiebreak])) === J(res.order.map(i => [res.rows[i].total, res.rows[i].tiebreak])), 'orden final');
  const top = res.rows[order[0]]; const wins = order.filter(i => res.rows[i].total === top.total && res.rows[i].tiebreak === top.tiebreak);
  ok('F-winners', J(wins.slice().sort()) === J(res.winners.slice().sort()), 'ganadores / empate');
  s.players.forEach((p, i) => ok('F-tiebreak', res.rows[i].tiebreak === p.wood + p.clay + p.reed + p.stone, 'desempate = materiales de construcción'));
  ok('F-no-pending', !s.pending || s.pending.kind === 'notice', 'decisión pendiente tras el final');
}

/* Escenario fijo: «sin casillas usables» — un jugador con 2 personas que no puede usar nada se salta UNA persona por turno y el puntero de turno avanza (007: si no puedes colocar, pasas) */
function skipScenario() {
  const s = C.newGame({ players: [{ name: 'P0' }, { name: 'P1' }, { name: 'P2' }], seed: 77, settings: { notices: false } }); s.settings.cards = false; E.run(s); ctx = '[escenario salto de turno]';
  s.pending = null; s.stack = []; s.round = 5; s.phase = 'work'; s.turn = 0; s.start = 0;
  for (const id in s.spaces) { const q = s.spaces[id]; q.blocked = false; q.occ = []; if (q.round) q.revealed = q.round <= 5; }
  for (const id in s.spaces) { const q = s.spaces[id]; if (q.round && !q.revealed) continue; if (id !== 'farmland') q.occ = [2]; }
  const [p0, p1, p2] = s.players; p0.cells = p0.cells.map(() => 1); p0.people = 2; p1.people = 1; p2.people = 0;
  for (const p of s.players) { p.placed = 0; p.newborn = 0; p.homePeople = p.people; for (const r of RES) p[r] = 0; p.animals = { sheep: 0, boar: 0, cattle: 0 }; p.majors = []; }
  s.log.length = 0; E.run(s);
  const skips = pid => s.log.filter(e => /cannot use any action space/.test(e.t) && e.p === pid && e.r === 5).length;
  ok('K-first', s.pending && s.pending.kind === 'place' && s.pending.pid === 1, () => 'tras saltar a P0 debe jugar P1, pendiente: ' + J(s.pending && [s.pending.kind, s.pending.pid]));
  ok('K-one-skip', skips(0) === 1, () => 'P0 se salta ' + skips(0) + ' veces antes de que juegue P1 (debe ser 1)');
  if (!(s.pending && s.pending.pid === 1)) return;
  ok('K-only-farmland', s.pending.options.filter(o => o.space).map(o => o.space).join() === 'farmland', () => 'opciones de P1 ' + J(s.pending.options.map(o => o.id)));
  const i = s.pending.options.findIndex(o => o.space === 'farmland'); E.choose(s, i); E.run(s); if (s.pending && s.pending.kind === 'plow') { E.choose(s, 0); E.run(s); }
  ok('K-round-moves', s.round === 6 && s.pending && s.pending.kind === 'place', () => 'la ronda debe pasar a 6 (ronda ' + s.round + ')');
  ok('K-skips-total', s.log.filter(e => /cannot use any action space/.test(e.t) && e.p === 0 && e.r === 5).length === 2 && !s.log.some(e => /cannot use/.test(e.t) && e.p === 1), 'P0 debe saltarse sus 2 personas y P1 ninguna');
}
skipScenario();
for (let g = 0; g < N; g++) game(1 + (g % 6));
const ids = Object.keys(V); console.log(J({ partidas: N, checks, cobertura: ST }));
if (!ids.length) console.log('SIN VIOLACIONES'); else for (const id of ids) console.log('  ' + id + ' x' + V[id] + ' :: ' + S[id].slice(0, 420));
process.exitCode = ids.length ? 1 : 0;
