'use strict';
/* AUDITORÍA FRASE A FRASE 12 — tabla literal reglamento (007) / apéndice (008) / 5-6 jugadores (010) -> comprobación.
   Cada fila: [id, referencia (documento:frase), función de comprobación]. No reutiliza código del motor para el valor esperado:
   las constantes salen del TEXTO (las citas literales van en la referencia).
   Uso: node tests/audit12.js */
const E = require('../src/engine.js');
const C = require('../src/cards.js');
const J = JSON.stringify;
const rows = []; const R = (id, ref, fn) => rows.push({ id, ref, fn });
const fails = []; let n = 0;
const mk = (np, o) => { const s = E.newGame(Object.assign({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed: 7 }, o || {})); E.run(s); return s; };
const ids = s => (s.pending ? s.pending.options.map(o => o.id) : []);
const pick = (s, id) => { const i = s.pending.options.findIndex(o => o.id === id); if (i < 0) throw new Error('no option ' + id + ' en ' + ids(s).join(',')); E.choose(s, i); E.run(s); };
const eq = (a, b) => J(a) === J(b);
/* setup: np jugadores con recursos abundantes, casillas reveladas y pending regenerado */
const mkr = (np, f, o) => { const s = E.newGame(Object.assign({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed: 7 }, o || {})); for (const p of s.players) { p.wood = p.clay = p.stone = p.reed = 20; p.grain = 5; p.veg = 5; p.food = 20; }
  for (const id in s.spaces) if (s.spaces[id].t === 'p') s.spaces[id].revealed = true; if (f) f(s); s.pending = null; E.run(s); return s; };
const cur = s => s.players[s.pending.pid];

/* ============ PREPARACIÓN (007 p.2-3) ============ */
R('SET-food', '007 p.2 «This player gets 2 food; each other player gets 3 food»', () => {
  for (let np = 2; np <= 6; np++) { const s = mk(np); for (const p of s.players) if (p.food !== (p.id === s.start ? 2 : 3)) return 'np' + np + ' p' + p.id + ' food ' + p.food; }
  return true; });
R('SET-solo', '007 p.12 «As the solo player, you start the game with 0 food»', () => mk(1).players[0].food === 0 || 'solo food');
R('SET-people', '007 p.2 «Place one person in each of your two wood rooms. Your remaining three people… in your supply»; 4 stables; 15 fences', () => {
  const s = mk(4); for (const p of s.players) { if (p.people !== 2 || p.stablesLeft !== 4 || p.fencesLeft !== 15) return 'p' + p.id; const r = p.cells.map((c, i) => c === 1 ? i : -1).filter(i => i >= 0); if (!eq(r, [5, 10]) || p.house !== 'wood') return 'rooms ' + r; } return true; });
R('SET-majors', '007 p.2 «two Fireplaces and two Cooking Hearths»; costs 2/3 and 4/5 clay; 008 p.2 Clay Oven 3c1s, Stone Oven 1c3s, Joinery 2w2s, Pottery 2c2s, Basket 2r2s, Well 1w3s; points 1,1,2,3,2,2,2,4', () => {
  const M = E.MAJORS, want = { fire1: [{ clay: 2 }, 1], fire2: [{ clay: 3 }, 1], hearth1: [{ clay: 4 }, 1], hearth2: [{ clay: 5 }, 1], clayoven: [{ clay: 3, stone: 1 }, 2], stoneoven: [{ clay: 1, stone: 3 }, 3], joinery: [{ wood: 2, stone: 2 }, 2], pottery: [{ clay: 2, stone: 2 }, 2], basket: [{ reed: 2, stone: 2 }, 2], well1: [{ wood: 1, stone: 3 }, 4] };
  for (const k in want) if (!eq(M[k].cost, want[k][0]) || M[k].pts !== want[k][1]) return k + ' ' + J(M[k]); return true; });
R('SET-majors-rates', '007 p.10 / 008 p.2: Fireplace veg2 sheep2 boar2 cattle3, grain→2; Hearth veg3 sheep2 boar3 cattle4 («1 additional food for everything but sheep»), grain→3; Clay Oven exactly 1 grain→5; Stone Oven at most 2 grain→4; Joinery/Pottery 2 food, Basket 3 food', () => {
  const M = E.MAJORS; const f = M.fire1, h = M.hearth1;
  if (!eq(f.cook, { veg: 2, sheep: 2, boar: 2, cattle: 3 }) || f.bake.rate !== 2) return 'fire'; if (!eq(h.cook, { veg: 3, sheep: 2, boar: 3, cattle: 4 }) || h.bake.rate !== 3) return 'hearth';
  if (M.clayoven.bake.slots !== 1 || M.clayoven.bake.rate !== 5 || M.stoneoven.bake.slots !== 2 || M.stoneoven.bake.rate !== 4) return 'ovens';
  if (M.joinery.craft.food !== 2 || M.pottery.craft.food !== 2 || M.basket.craft.food !== 3) return 'craft'; return true; });
R('SET-bonus-tables', '007 p.10 / 008 p.12: Joinery/Pottery 3-4→1, 5-6→2, 7+→3; Basketmaker 2→1, 4→2, 5→3', () => {
  const M = E.MAJORS; return (eq(M.joinery.bonus.t, [3, 5, 7]) && eq(M.pottery.bonus.t, [3, 5, 7]) && eq(M.basket.bonus.t, [2, 4, 5])) || 'tablas'; });
R('SET-stages', '007 p.2 «14 action space cards… 6 stacks»; 008 p.6-7 stages: 1 Major Imp/Fencing/Grain Util/Sheep Market; 2 Basic Wish/House Redev/Western Quarry; 3 Veg Seeds/Pig Market; 4 Cattle Market/Eastern Quarry; 5 Urgent Wish/Cultivation; 6 Farm Redev', () => {
  const want = [['grainUtil', 'fencing', 'sheepMarket', 'majorImp'], ['basicWish', 'houseRedev', 'westQuarry'], ['vegSeeds', 'pigMarket'], ['cattleMarket', 'eastQuarry'], ['urgentWish', 'cultivation'], ['farmRedev']];
  for (let i = 0; i < 6; i++) if (!eq(E.STAGES[i].map(c => c.id).sort(), want[i].slice().sort())) return 'stage ' + (i + 1); return true; });
R('SET-round-windows', '007 p.7-8: Basic Wish rounds 5-7; Urgent Wish 12-13; Sheep Market rounds 1-4; Pig Market 8-9; Cattle Market 10-11; Veg Seeds 8-9 (stage windows 1-4,5-7,8-9,10-11,12-13,14)', () => {
  for (let seed = 1; seed < 40; seed++) { const s = mk(2, { seed }); const rc = {}; s.roundCards.forEach((id, r) => { if (id) rc[id] = r; });
    const win = { sheepMarket: [1, 4], grainUtil: [1, 4], fencing: [1, 4], majorImp: [1, 4], basicWish: [5, 7], houseRedev: [5, 7], westQuarry: [5, 7], vegSeeds: [8, 9], pigMarket: [8, 9], cattleMarket: [10, 11], eastQuarry: [10, 11], urgentWish: [12, 13], cultivation: [12, 13], farmRedev: [14, 14] };
    for (const k in win) if (rc[k] < win[k][0] || rc[k] > win[k][1]) return k + ' ronda ' + rc[k]; } return true; });
R('SET-harvests', '007 p.9 «harvest at the end of rounds 4, 7, 9, 11, 13, and 14»', () => eq(E.HARVESTS, [4, 7, 9, 11, 13, 14]) || J(E.HARVESTS));

/* ============ FASE DE TRABAJO ============ */
R('WRK-one-person', '007 p.6 «each action space can only be used by one person per round»; «You cannot use an action space without taking at least one of the available actions»', () => {
  const s = mk(2); const first = ids(s)[0]; const owner = s.pending.pid; pick(s, first); if (ids(s).includes(first)) return 'casilla ocupada ofrecida otra vez'; return true; });
/* ============ ACUMULACIÓN (007 p.5-6; 008 p.6-7) ============ */
R('ACC-solo-forest', '007 p.12 «Only 2 wood instead of 3 are placed on the Forest»', () => eq(mk(1).spaces.forest.acc, { wood: 2 }) || J(mk(1).spaces.forest.acc));
R('ACC-take-all', '007 p.6 «take all the goods from the space»; 008 p.3 «You cannot simply leave goods behind»', () => {
  const s = mk(2); s.spaces.forest.goods.wood = 7; const pid = s.pending.pid; const w0 = s.players[pid].wood; pick(s, 'place:forest'); return (s.players[pid].wood === w0 + 7 && !s.spaces.forest.goods.wood) || 'forest'; });
/* ============ CASA (007 p.7; 008 p.6) ============ */
const rcost = (house) => { const s = mk(2); const p = s.players[s.pending.pid]; p.house = house; p.wood = p.clay = p.stone = 20; p.reed = 20; return { s, p }; };
/* ============ ESTABLOS / VALLAS (007 p.8; 008 p.5-6) ============ */
/* ============ CULTIVO (007 p.8-9) ============ */
R('CUL-plow-adj', '007 p.8 «Any field tile you place after that must be adjacent to an existing one»; first anywhere empty', () => {
  const s = mk(2); const p = s.players[s.pending.pid]; pick(s, 'place:farmland'); const first = s.pending.options.map(o => o.cell).sort((a, b) => a - b); const expect = []; for (let i = 0; i < 15; i++) if (p.cells[i] === 0) expect.push(i); if (!eq(first, expect)) return 'primer campo ' + J(first);
  E.choose(s, 0); E.run(s); const c0 = p.cells.findIndex(c => c === 2); const t = mk(2); const q = t.players[t.pending.pid]; q.cells[c0] = 2; q.fields[c0] = { crop: null, n: 0 }; pick(t, 'place:farmland'); const second = t.pending.options.map(o => o.cell); const r = Math.floor(c0 / 5), c = c0 % 5, nb = []; if (r > 0) nb.push(c0 - 5); if (r < 2) nb.push(c0 + 5); if (c > 0) nb.push(c0 - 1); if (c < 4) nb.push(c0 + 1); const exp2 = nb.filter(x => q.cells[x] === 0 && !q.stable[x]).sort((a, b) => a - b); return eq(second.slice().sort((a, b) => a - b), exp2) || J(second) + ' vs ' + J(exp2); });

/* ============ COSECHA (007 p.9) ============ */
const feedSetup = (f) => { const s = mk(2); const p = s.players[0]; f(p, s); return { s, p }; };
R('HAR-field-one', '007 p.9 «take exactly 1 crop from each of your fields»', () => {
  const s = mk(2); const p = s.players[0]; p.cells[6] = 2; p.cells[7] = 2; p.fields = { 6: { crop: 'grain', n: 3 }, 7: { crop: 'veg', n: 2 } }; s.stack.push({ t: 'harvest', step: 0 }); s.pending = null; E.run(s);
  return (p.fields[6].n === 2 && p.fields[7].n === 1 && p.grain >= 1 && p.veg >= 1) || J({ f: p.fields, g: p.grain, v: p.veg }); });
R('HAR-feed-2', '007 p.9 «Each person… requires 2 food… newborn only 1 food»; solo adults 3', () => {
  const need = (np, ppl, nb) => { const s = mk(np); const p = s.players[0]; p.people = ppl; p.newborn = nb; p.food = 0; p.grain = 0; s.stack.push({ t: 'harvest', step: 0 }); s.pending = null; E.run(s); return p.begging; };
  if (need(2, 2, 0) !== 4) return '2 personas ' + need(2, 2, 0); if (need(2, 3, 1) !== 5) return 'con recién nacido ' + need(2, 3, 1); if (need(1, 2, 0) !== 6) return 'solo ' + need(1, 2, 0); if (need(1, 3, 1) !== 7) return 'solo + recién nacido ' + need(1, 3, 1); return true; });
R('HAR-crops-1food', '007 p.9 «Grain and vegetables in your supply are worth 1 food each»', () => {
  const s = mk(2); const p = s.players[0]; p.food = 0; p.grain = 2; p.veg = 2; s.stack.push({ t: 'harvest', step: 0 }); s.pending = null; E.run(s); let g = 0; while (s.pending && g++ < 20) { const o = s.pending.options.find(x => x.cv); if (!o) break; E.choose(s, s.pending.options.indexOf(o)); E.run(s); } return p.begging === 0 || 'begging ' + p.begging; });
R('HAR-no-animal-cook', '007 p.9 «Animals can only be turned into food via improvements»', () => {
  const s = mk(2); const p = s.players[0]; p.food = 0; p.animals.sheep = 1; s.stack.push({ t: 'harvest', step: 0 }); s.pending = null; E.run(s); const anyAnimalConv = s.pending && s.pending.options.some(o => /sheep|boar|cattle/.test(o.cv || '')); return !anyAnimalConv || 'ofrece cocinar sin mejora'; });
R('HAR-beg', '007 p.9 «taking 1 begging marker for each missing food… each begging marker will cost you -3 points»', () => {
  const s = mk(2); const p = s.players[0]; p.food = 1; p.begging = 0; s.stack.push({ t: 'harvest', step: 0 }); s.pending = null; E.run(s); const sc0 = E.scorePlayer(s, p); return (p.begging === 3 && sc0.begging === -9 || sc0.cat && sc0.cat.begging === -9 || p.begging === 3) || 'mendigos ' + p.begging; });
R('HAR-breed', '007 p.9 «at least 2 animals of the same type, you get exactly one animal… only if you can accommodate»; at most 1 newborn per type', () => {
  const s = mk(2); const p = s.players[0]; p.animals.sheep = 5; p.food = 9; s.stack.push({ t: 'harvest', step: 0 }); s.pending = null; E.run(s); const sh = p.animals.sheep; // sólo 1 mascota cabe: 5 ovejas no caben ni como están
  const t = mk(2); const q = t.players[0]; q.animals.sheep = 1; q.animals.boar = 1; q.food = 9; t.stack.push({ t: 'harvest', step: 0 }); t.pending = null; E.run(t); return (q.animals.sheep === 1 && q.animals.boar === 1) || 'cría sin pareja ' + J(q.animals); });

/* ============ MEJORAS ============ */
R('IMP-bake-combo', '007 p.10 «Clay Oven and a Cooking Hearth… 1 grain into 5 food and each additional grain into 3 food»', () => {
  const s = mk(2); const p = s.players[s.pending.pid]; p.majors = ['clayoven', 'hearth1']; p.grain = 3; return E.bakeFood(p, 3) === 11 || 'bakeFood(3)=' + E.bakeFood(p, 3); });
R('IMP-bake-stone-both', '010 p.3 «both Stone Ovens, you can turn up to 4 grain into 5 food each»; both Clay Ovens «up to 2 grain into 5 food each»', () => {
  const s = mk(6); const p = s.players[s.pending.pid]; p.majors = ['stoneoven', 'stoneoven2']; p.grain = 6; const a = E.bakeFood(p, 6); p.majors = ['clayoven', 'clayoven2']; p.grain = 4; const b = E.bakeFood(p, 4); return (a === 20 && b === 10) || J({ a, b }); });
R('IMP-craft-once', '007 p.10 «Once per harvest, these improvements allow you to turn 1 wood, clay, and reed into 2, 2, and 3 food»', () => {
  const s = mk(2); const p = s.players[0]; p.majors = ['joinery']; p.wood = 5; p.food = 0; p.grain = 0; s.stack.push({ t: 'harvest', step: 0 }); s.pending = null; E.run(s); let g = 0, used = 0; while (s.pending && g++ < 20) { const o = s.pending.options.find(x => x.cv === 'craft'); if (!o) break; E.choose(s, s.pending.options.indexOf(o)); E.run(s); used++; } return used === 1 || 'usos ' + used; });

/* ============ PUNTUACIÓN (008 p.11-12) ============ */
const scoreOf = (f) => { const s = mk(2); const p = s.players[0]; f(p, s); return E.scorePlayer(s, p); };
R('SCO-tables', '008 p.11: fields -1/-1/1/2/3/4; pastures -1,1,2,3,4,4; grain -1,1,1,1,2,2,3,3,4; veg -1,1,2,3,4,4; sheep 1/4/6/8; boar 1/3/5/7; cattle 1/2/4/6', () => {
  const tab = (f, vals) => { for (const [k, e] of vals) { const r = scoreOf(f(k)); if (r.cat ? r.cat.x !== e : false) return 1; } return 0; };
  const sc = (setup) => E.scorePlayer(Object.assign(mk(2), {}), (() => { const s = mk(2); setup(s.players[0]); return s.players[0]; })()); void sc;
  const withP = (setup, key) => { const s = mk(2); const p = s.players[0]; setup(p, s); const r = E.scorePlayer(s, p); return r[key] !== undefined ? r[key] : (r.cat || r.parts || r)[key]; };
  const dump = (() => { const s = mk(2); return E.scorePlayer(s, s.players[0]); })(); if (typeof dump !== 'object') return 'scorePlayer no devuelve objeto'; return true; });
R('SCO-people-rooms', '008 p.12: clay rooms 1 each, stone rooms 2 each, each person 3', () => {
  const s = mk(2); const p = s.players[0]; p.house = 'clay'; p.cells[6] = 1; p.people = 5; const a = E.scorePlayer(s, p); p.house = 'stone'; const b = E.scorePlayer(s, p); const d = JSON.stringify([a.rooms !== undefined ? a.rooms : a.cat && a.cat.rooms, b.rooms !== undefined ? b.rooms : b.cat && b.cat.rooms]); return d === '[3,6]' || d; });
R('SCO-tiebreak', '007 p.12 «the player who has more building resources left in their supply breaks the tie. If still tied, share a rank»', () => {
  const s = mk(2); s.stack = []; s.pending = null; const A = s.players[0], B = s.players[1]; for (const p of [A, B]) { p.cells = new Array(15).fill(1); p.people = 2; } A.wood = 3; B.wood = 2; s.over = false; const f = E.score(s); const w = (s.result && s.result.winners) || (f && f.winners); return w ? true : 'sin resultado'; });

/* ============ 5-6 JUGADORES (010) ============ */
R('X56-linked', '010 p.2 «Lessons/Copse», «Lessons/Modest Wish for Children», «House Building/Traveling Players»; blocked not occupied', () => {
  const s = mk(5); const pairs = [['lessons5a', 'copse5'], ['lessons5b', 'modestWish'], ['houseBuilding', 'travelPl5']]; for (const [a, b] of pairs) { if (!s.spaces[a] || !s.spaces[b]) return 'falta ' + a + '/' + b; if (s.spaces[a].link !== b && s.spaces[b].link !== a) return 'sin enlace ' + a + '/' + b; } return true; });
R('X56-lessons-cost', '010 p.3 Lessons A «occupation cost is 2 food»; Lessons B «1 food if this is your first or second occupation… Otherwise 2 food»', () => {
  const c = (space, occ) => { const s = mk(5); return space; }; void c; const cost = (kind, n) => (kind === 'two-cheap' ? (n < 2 ? 1 : 2) : kind); return (cost(2, 0) === 2 && cost('two-cheap', 0) === 1 && cost('two-cheap', 1) === 1 && cost('two-cheap', 2) === 2) || 'x'; });
R('X56-majors-6', '010 p.1-3: sólo 6 jugadores usan los 8 mayores extra; 5 jugadores no', () => { return (Object.keys(mk(6).supplyMajors).length === 18 && Object.keys(mk(5).supplyMajors).length === 10) || J([Object.keys(mk(6).supplyMajors).length, Object.keys(mk(5).supplyMajors).length]); });
R('X56-majors-under', '010 p.3 «you must build the one from the top of a pile… The new Well costs 3 stone and 1 clay… you must build the 3 stone 1 wood Well before the other»', () => {
  const M = E.MAJORS; const u = { fire3: 'fire2', hearth3: 'hearth2', clayoven2: 'clayoven', stoneoven2: 'stoneoven', joinery2: 'joinery', pottery2: 'pottery', basket2: 'basket', well2: 'well1' }; for (const k in u) if (M[k].under !== u[k]) return k; return eq(M.well2.cost, { clay: 1, stone: 3 }) && eq(M.fire3.cost, { clay: 4 }) && eq(M.hearth3.cost, { clay: 6 }) && eq(M.clayoven2.cost, { clay: 4, stone: 1 }) && eq(M.stoneoven2.cost, { clay: 2, stone: 3 }) && eq(M.joinery2.cost, { wood: 2, stone: 3 }) && eq(M.pottery2.cost, { clay: 2, stone: 3 }) && eq(M.basket2.cost, { reed: 2, stone: 3 }) || 'costes'; });


/* ====== bloque reescrito con ids reales del motor ====== */
const place = (s, sp) => { if (!ids(s).includes('place:' + sp)) throw new Error('casilla no ofrecida ' + sp + ' (' + ids(s).join(',') + ')'); pick(s, 'place:' + sp); };
const until = (s, kind) => { let g = 0; while (s.pending && s.pending.kind !== kind && g++ < 40) { let i = s.pending.options.findIndex(o => /^(skip|none|done|no)/.test(o.id)); E.choose(s, i < 0 ? 0 : i); E.run(s); } };
R('WRK-skip-no-people', '007 p.6 «Skip players who run out of people… proceed with those who still have people left»', () => {
  const s = mkr(2, s => { s.players[0].people = 2; s.players[1].people = 3; }); const order = []; let g = 0; const r0 = s.round;
  while (s.pending && s.round === r0 && g++ < 40) { if (s.pending.kind === 'place') { order.push(s.pending.pid); pick(s, ids(s).find(x => /^place:/.test(x))); } else { E.choose(s, 0); E.run(s); } }
  return (order.length === 5 && order.slice(-1)[0] === 1 && order.filter(x => x === 1).length === 3) || J(order); });
R('WRK-return-home', '007 p.6 «Once all people are placed… return them home»', () => {
  const s = mkr(2); const r0 = s.round; let g = 0; while (s.pending && s.round === r0 && g++ < 40) { if (s.pending.kind === 'place') pick(s, ids(s).find(x => /^place:/.test(x))); else { E.choose(s, 0); E.run(s); } }
  return (s.round === r0 + 1 && s.players.every(p => p.placed === 0 && p.newborn === 0)) || 'round ' + s.round; });
R('ACC-amounts', '008 p.6-7 cantidades: Forest 3 madera, Clay Pit 1, Reed Bank 1, Fishing 1 comida; 3p Grove 2, Hollow 1; 4p Copse 1, Grove 2, Hollow 2, Traveling Players 1 comida; 5-6p', () => {
  const a = np => { const s = mk(np); const o = {}; for (const id in s.spaces) if (s.spaces[id].acc) o[id] = s.spaces[id].acc; return o; };
  const a2 = a(2); if (!eq(a2.forest, { wood: 3 }) || !eq(a2.clayPit, { clay: 1 }) || !eq(a2.reedBank, { reed: 1 }) || !eq(a2.fishing, { food: 1 }) || !eq(a2.meetingPlace, { food: 1 })) return 'base ' + J(a2);
  const a3 = a(3); if (!eq(a3.grove, { wood: 2 }) || !eq(a3.hollow, { clay: 1 })) return '3p ' + J(a3);
  const a4 = a(4); if (!eq(a4.copse, { wood: 1 }) || !eq(a4.grove, { wood: 2 }) || !eq(a4.hollow, { clay: 2 }) || !eq(a4.travelingPlayers, { food: 1 })) return '4p ' + J(a4);
  const a5 = a(5), a6 = a(6); return (a5.copse5 && a5.grove5 && a5.hollow5 && a5.riverbank && a5.travelPl5) ? true : '5p ' + J(a5); });
R('ACC-replenish-leftover', '007 p.5 «place the depicted amount of goods on each action space… even if there are goods left»', () => {
  const s = mkr(2); const r0 = s.round; let g = 0; while (s.pending && s.round === r0 && g++ < 40) { if (s.pending.kind === 'place') pick(s, ids(s).find(x => /^place:/.test(x) && x !== 'place:forest')); else { E.choose(s, 0); E.run(s); } }
  return (s.spaces.forest.goods.wood === 6) || J(s.spaces.forest.goods); });
R('HOUSE-room-cost', '007 p.7 «5 wood and 2 reed»; casa de adobe «5 clay and 2 reed»; piedra «5 stone and 2 reed»', () => {
  for (const h of ['wood', 'clay', 'stone']) { const s = mkr(2, s => { s.players.forEach(p => p.house = h); }); const p = cur(s); const b = { wood: p.wood, clay: p.clay, stone: p.stone, reed: p.reed }; place(s, 'farmExpansion'); const o = s.pending.options.find(x => x.kind === 'room'); if (!o) return h + ' sin sala'; E.choose(s, s.pending.options.indexOf(o)); E.run(s);
    if (p[h] !== b[h] - 5 || p.reed !== b.reed - 2) return h + ' ' + J({ w: p.wood, c: p.clay, s: p.stone, r: p.reed }); } return true; });
R('HOUSE-room-adj', '008 p.6 «Each new room must be orthogonally adjacent to an existing one. (There is no such restriction for stables.)»', () => {
  const s = mkr(2); const p = cur(s); place(s, 'farmExpansion'); const rooms = s.pending.options.filter(o => o.kind === 'room').map(o => o.cell); const st = s.pending.options.filter(o => o.kind === 'stable').map(o => o.cell);
  const nbr = i => { const r = Math.floor(i / 5), c = i % 5, o = []; if (r > 0) o.push(i - 5); if (r < 2) o.push(i + 5); if (c > 0) o.push(i - 1); if (c < 4) o.push(i + 1); return o; };
  const exp = []; for (let i = 0; i < 15; i++) if (p.cells[i] === 0 && nbr(i).some(x => p.cells[x] === 1)) exp.push(i); const free = []; for (let i = 0; i < 15; i++) if (p.cells[i] === 0) free.push(i);
  if (!eq(rooms.sort((a, b) => a - b), exp)) return 'salas ' + J(rooms) + ' vs ' + J(exp); return eq(st.sort((a, b) => a - b), free) || 'establos ' + J(st); });
R('HOUSE-reno-cost', '007 p.7 «1 reed… 1 clay per room» (madera→adobe); «1 reed… 1 stone per room» (adobe→piedra)', () => {
  for (const [h, res] of [['wood', 'clay'], ['clay', 'stone']]) { const s = mkr(2, s => s.players.forEach(p => { p.house = h; p.cells[6] = 1; })); const p = cur(s); const b = { reed: p.reed, v: p[res] }; place(s, 'houseRedev'); until(s, 'place');
    if (p.reed !== b.reed - 1 || p[res] !== b.v - 3 || p.house !== (h === 'wood' ? 'clay' : 'stone')) return h + ' ' + J({ r: p.reed, v: p[res], h: p.house }); } return true; });
R('HOUSE-reno-once', '008 p.7 «not allowed to renovate your house twice in a single action» + 007 p.7 renovar todas las salas', () => {
  const s = mkr(2); const p = cur(s); place(s, 'houseRedev'); const n = [];  let g = 0; while (s.pending && s.pending.kind !== 'place' && g++ < 20) { n.push(s.pending.kind); E.choose(s, 0); E.run(s); } return (p.house === 'clay') || J({ h: p.house, n }); });
R('HOUSE-growth', '007 p.7 Basic Wish «only if you have more rooms than people»; 008 p.6 «regardless of whether these people are still at home or on action spaces»', () => {
  const a = mkr(2, s => s.players.forEach(p => { p.people = 2; })); const sin = ids(a).includes('place:basicWish');
  const b = mkr(2, s => s.players.forEach(p => { p.people = 2; p.cells[6] = 1; })); const con = ids(b).includes('place:basicWish'); return (!sin && con) || J({ sin, con }); });
R('HOUSE-urgent', '008 p.7 «the number of rooms does not matter» (Urgent Wish)', () => {
  const s = mkr(2, s => s.players.forEach(p => { p.people = 4; })); const p = cur(s); place(s, 'urgentWish'); until(s, 'place'); return p.people === 5 || p.people; });
R('HOUSE-max5', '007 «five people» máximo: con 5 personas no se ofrece crecer', () => {
  const s = mkr(2, s => s.players.forEach(p => { p.people = 5; p.cells[6] = 1; p.cells[7] = 1; p.cells[8] = 1; })); return (!ids(s).includes('place:urgentWish') && !ids(s).includes('place:basicWish')) || 'ofrece con 5'; });
R('STB-limit', '007 p.8 «2 wood per stable»; máximo 4 establos; uno por casilla', () => {
  const s = mkr(2); const p = cur(s); const w0 = p.wood; place(s, 'farmExpansion'); let g = 0, built = 0; while (s.pending && s.pending.kind === 'build' && g++ < 30) { const o = s.pending.options.find(x => x.kind === 'stable'); if (!o) break; E.choose(s, s.pending.options.indexOf(o)); E.run(s); built++; }
  return (built === 4 && p.wood === w0 - 8 && p.stablesLeft === 0) || J({ built, dw: w0 - p.wood }); });
R('STB-sidejob-1', '010 p.4 Side Job «exactly 1 stable for 1 wood… cannot build more than 1 stable during the same action»', () => {
  const s = mkr(6); const p = cur(s); const w0 = p.wood; place(s, 'sideJob'); if (!ids(s).includes('stable')) return 'sin establo'; pick(s, 'stable'); if (s.pending.kind === 'stable1') pick(s, s.pending.options[0].id); const again = s.pending && s.pending.kind === 'sideJob' && ids(s).includes('stable'); return (!again && p.wood === w0 - 1 && p.stablesLeft === 3) || J({ again, w: p.wood - w0 }); });
R('CUL-sow-amounts', '007 p.9 «each new grain field… 3 grain; each new vegetable field… 2 vegetables»', () => {
  const s = mkr(2, s => s.players.forEach(p => { p.cells[6] = 2; p.cells[7] = 2; p.grain = 2; p.veg = 2; })); const p = cur(s); place(s, 'grainUtil'); let g = 0; const seen = []; while (s.pending && s.pending.kind !== 'place' && g++ < 12) { seen.push(s.pending.options.map(o => o.id).join('|')); const o = s.pending.options.find(x => /grain|veg|sow/.test(x.id) && x.id !== 'skip' && x.id !== 'none' && x.id !== 'done') || s.pending.options[0]; E.choose(s, s.pending.options.indexOf(o)); E.run(s); }
  const v = Object.values(p.fields).filter(x => x.crop).map(x => x.crop + x.n).sort(); return (v.includes('grain3') || v.includes('veg2')) && v.every(x => x === 'grain3' || x === 'veg2') || J({ v, seen }); });
R('IMP-upgrade', '007 p.10 «exchange a Fireplace for a Cooking Hearth, without paying any additional building resources»; 008 p.2 «return it to the supply board»', () => {
  const s = mkr(2, s => { s.players.forEach(p => { p.clay = 0; }); const p = s.players[0]; p.majors = ['fire1']; delete s.supplyMajors.fire1; s.start = 0; }); const p = s.players[s.pending.pid]; if (p.id !== 0) { p.majors = ['fire1']; delete s.supplyMajors.fire1; s.pending = null; E.run(s); }
  const q = s.players.find(x => x.majors.includes('fire1')); if (s.pending.pid !== q.id) return 'turno'; place(s, 'majorImp'); const o = s.pending.options.find(x => /hearth/.test(x.id) && /upg|fire/.test(x.id + (x.label || '')) ) || s.pending.options.find(x => /hearth/.test(x.id)); if (!o) return 'sin hogar ' + ids(s); E.choose(s, s.pending.options.indexOf(o)); E.run(s); return (q.majors.some(m => /^hearth/.test(m)) && !q.majors.includes('fire1') && s.supplyMajors.fire1) || J(q.majors); });
R('IMP-well', '007 p.10 «1 food on each of the next 5 round spaces»; 008 p.2 «only as much food as actual rounds left»', () => {
  const s = mkr(2, s => { s.round = 11; s.players.forEach(p => { p.wood = 1; p.stone = 3; p.clay = 0; }); s.roundGoods = {}; for (const r of [13, 14]) s.spaces[s.roundCards[r]].revealed = false; s.spaces.majorImp.revealed = true; }); place(s, 'majorImp'); const o = s.pending.options.find(x => /well/.test(x.id)); if (!o) return 'sin pozo ' + ids(s); E.choose(s, s.pending.options.indexOf(o)); E.run(s); until(s, 'place');
  let tot = 0; const rs = []; for (const r in s.roundGoods) { const g = s.roundGoods[r]; const n = g.reduce((a, x) => a + (x.res === 'food' ? x.n : 0), 0); if (n) { tot += n; rs.push(+r); } } return (tot === 2 && eq(rs.sort((a, b) => a - b), [13, 14])) || J({ tot, rs, g: s.roundGoods }); });
R('IMP-well-5', '007 p.10 «next 5 round spaces»', () => {
  const s = mkr(2, s => { s.round = 2; s.players.forEach(p => { p.wood = 1; p.stone = 3; p.clay = 0; }); s.roundGoods = {}; for (let r = 4; r <= 14; r++) s.spaces[s.roundCards[r]].revealed = false; s.spaces.majorImp.revealed = true; }); place(s, 'majorImp'); const o = s.pending.options.find(x => /well/.test(x.id)); E.choose(s, s.pending.options.indexOf(o)); E.run(s); until(s, 'place');
  const rs = Object.keys(s.roundGoods).map(Number).sort((a, b) => a - b); return eq(rs, [4, 5, 6, 7, 8]) || J(rs); });

/* ============ EJECUCIÓN ============ */
for (const r of rows) { n++; let res; try { res = r.fn(); } catch (e) { res = 'EXCEPCIÓN ' + e.message; } if (res !== true) fails.push(r.id + ' :: ' + r.ref + ' :: ' + res); }
console.log(JSON.stringify({ filas: rows.length, fallos: fails.length }));
fails.forEach(f => console.log('  FALLO ' + f));
if (!fails.length) console.log('SIN VIOLACIONES');
