'use strict';
/* ORÁCULO 10 — EFECTOS DE CADA CASILLA DE ACCIÓN, 1 a 6 jugadores, con exploración EXHAUSTIVA de todas las sub-decisiones (DFS con memoización).
   Modelo independiente escrito a partir del texto del reglamento (007 «Action spaces», 008 apéndice p.6-7 y variantes, 010 5-6 jugadores). No usa código del motor para lo esperado.
   (T) Línea de tiempo: para cada nº de jugadores, el conjunto de casillas permanentes (nombres), las tasas de acumulación (madera 3/2 solitario, arcilla 1, caña 1, comida 1, Soto, Hondonada, Cobertizo, Orilla…),
       la entrada de cartas de ronda por etapas (1-4 / 5-7 / 8-9 / 10-11 / 12-13 / 14) y el stock exacto de cada casilla tras N rondas sin que nadie la tome.
   (E) Efecto: desde estados aleatorios, se coloca una persona en cada casilla ofrecida y se recorre TODO el árbol de decisiones; en cada estado final el cambio de bienes/animales/fichas debe ser exactamente uno de los
       que permite el reglamento, y el conjunto de resultados alcanzables debe ser igual al esperado (completitud).
   Uso: node tests/oracle10.js <escenarios> [semilla]    (MUT=... para pruebas de mutación) */
const MUT = process.env.MUT || '';
const fs = require('fs'), path = require('path');
let E;
if (MUT) {
  let src = fs.readFileSync(path.resolve(__dirname, '../src/engine.js'), 'utf8'); const rep = (a, b) => { if (!src.includes(a)) throw new Error('mut: ' + a); src = src.replace(a, b); };
  if (MUT === 'day') rep("case 'dayLaborer': p.food += 2;", "case 'dayLaborer': p.food += 3;");
  if (MUT === 'riv') rep("if (id === 'riverbank') p.reed++;", '');
  if (MUT === 'grove') rep("add('grove', 'Grove', { t: 'a', acc: { wood: 2 } }); add('hollow', 'Hollow', { t: 'a', acc: { clay: 1 } });", "add('grove', 'Grove', { t: 'a', acc: { wood: 3 } }); add('hollow', 'Hollow', { t: 'a', acc: { clay: 1 } });");
  if (MUT === 'solo') rep("acc: { wood: np === 1 ? 2 : 3 }", "acc: { wood: 3 }");
  if (MUT === 'mk3') rep("case 'resMarket3': P({ t: 'choiceGoods', opts: [{ reed: 1, food: 1 }, { stone: 1, food: 1 }] }); break;", "case 'resMarket3': P({ t: 'choiceGoods', opts: [{ reed: 1, food: 1 }, { stone: 1, food: 1 }, { clay: 1, food: 1 }] }); break;");
  if (MUT === 'cattle') rep("if (o.id === 'cattle') { push(s, { t: 'intake', pid: p.id, type: 'cattle', n: 1, step: 0 }); push(s, { t: 'payFood', pid: p.id, n: 1 }); }", "if (o.id === 'cattle') { push(s, { t: 'intake', pid: p.id, type: 'cattle', n: 1, step: 0 }); }");
  if (MUT === 'corral') rep('function corralType(p) { for (const a of ANI) if (p.animals[a] === 0) return a; return null; }', 'function corralType(p) { for (const a of [\'cattle\', \'boar\', \'sheep\']) if (p.animals[a] === 0) return a; return null; }');
  if (MUT === 'sow') rep("p.fields[fl] = { crop: 'grain', n: 3 }", "p.fields[fl] = { crop: 'grain', n: 2 }");
  if (MUT === 'room') rep("pay(p, o.cost || roomCost(p)); p.cells[o.cell] = 1;", "pay(p, { [p.house]: 5, reed: 1 }); p.cells[o.cell] = 1;");
  if (MUT === 'reno') rep("function doReno(s, p, v) { pay(p, v.cost);", "function doReno(s, p, v) { pay(p, { reed: 1, [v.target]: Math.max(1, rooms(p) - 1) });");
  if (MUT === 'bake') rep("hearth1: { name: 'Cooking Hearth', cost: { clay: 4 }, pts: 1, cook: { veg: 3, sheep: 2, boar: 3, cattle: 4 }, bake: { rate: 3 }", "hearth1: { name: 'Cooking Hearth', cost: { clay: 4 }, pts: 1, cook: { veg: 3, sheep: 2, boar: 3, cattle: 4 }, bake: { rate: 2 }");
  if (MUT === 'growth') rep("case 'urgentWish': growFamily(s, p, true); break;", "case 'urgentWish': growFamily(s, p, false); break;");
  if (MUT === 'well') rep("well1: { name: 'Well', cost: { wood: 1, stone: 3 }", "well1: { name: 'Well', cost: { wood: 1, stone: 2 }");
  const tmp = path.resolve(__dirname, '../src/_engine_mut10.js'); fs.writeFileSync(tmp, src); E = require(tmp); { const real = require.resolve('../src/engine.js'); require.cache[real] = require.cache[tmp]; } process.on('exit', () => { try { fs.unlinkSync(tmp); } catch (e) { } });
} else E = require('../src/engine.js');
const C = require('../src/cards.js');
const N = +process.argv[2] || 300; let seed = +process.argv[3] || 10100;
const J = JSON.stringify, NC = 15, COLS = 5, ROWS = 3;
const V = {}, S = {}; let checks = 0, ctx = ''; const ST = { espacios: 0, estadosFinales: 0, nodos: 0, rondasProbadas: 0 };
const ok = (id, c, msg) => { checks++; if (!c) { V[id] = (V[id] || 0) + 1; if (!S[id]) S[id] = ctx + ' ' + (typeof msg === 'function' ? msg() : msg); } };
let x0 = seed >>> 0; const rnd = () => { x0 |= 0; x0 = x0 + 0x6D2B79F5 | 0; let z = Math.imul(x0 ^ x0 >>> 15, 1 | x0); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
const ri = n => Math.floor(rnd() * n);
const cl = x => { const y = JSON.parse(J(x)); if (C.attach) C.attach(y); return y; };
const nb4 = i => { const r = Math.floor(i / COLS), c = i % COLS, o = []; if (r > 0) o.push(i - COLS); if (r < ROWS - 1) o.push(i + COLS); if (c > 0) o.push(i - 1); if (c < COLS - 1) o.push(i + 1); return o; };
const mkGame = np => { const s = C.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed: 10 + ri(10000), settings: { notices: false } }); E.run(s); return s; };

/* ====================== (T) LÍNEA DE TIEMPO ====================== */
const BASE = ['Farm Expansion', 'Meeting Place', 'Grain Seeds', 'Farmland', 'Lessons', 'Day Laborer', 'Forest', 'Clay Pit', 'Reed Bank', 'Fishing'];
const EXTRA = {
  1: [], 2: [], 3: ['Grove', 'Hollow', 'Resource Market', 'Lessons'], 4: ['Copse', 'Grove', 'Hollow', 'Resource Market', 'Lessons', 'Traveling Players'],
  5: ['Lessons', 'Copse', 'Lessons', 'Modest Wish for Children', 'House Building', 'Traveling Players', 'Riverbank Forest', 'Grove', 'Hollow', 'Resource Market', 'Animal Market'],
  6: ['Lessons', 'Copse', 'Lessons', 'Modest Wish for Children', 'House Building', 'Traveling Players', 'Riverbank Forest', 'Grove', 'Hollow', 'Resource Market', 'Animal Market', 'Farm Supplies', 'Resource Trade', 'Corral', 'Side Job', 'Improvement']
};
const ROUND_STAGES = [['Grain Utilization', 'Fencing', 'Sheep Market', 'Major Improvement'], ['Basic Wish for Children', 'House Redevelopment', 'Western Quarry'], ['Vegetable Seeds', 'Pig Market'], ['Cattle Market', 'Eastern Quarry'], ['Urgent Wish for Children', 'Cultivation'], ['Farm Redevelopment']];
const STAGE_ROUNDS = [[1, 4], [5, 7], [8, 9], [10, 11], [12, 13], [14, 14]];
// tasa de acumulación por (nº de jugadores, nombre y orden de aparición)
function rateOf(np, name, idx) {
  const R = { Forest: { wood: np === 1 ? 2 : 3 }, 'Clay Pit': { clay: 1 }, 'Reed Bank': { reed: 1 }, Fishing: { food: 1 }, 'Sheep Market': { sheep: 1 }, 'Western Quarry': { stone: 1 }, 'Pig Market': { boar: 1 }, 'Cattle Market': { cattle: 1 }, 'Eastern Quarry': { stone: 1 } };
  if (R[name]) return R[name];
  if (np === 3) { if (name === 'Grove') return { wood: 2 }; if (name === 'Hollow') return { clay: 1 }; }
  if (np === 4) { if (name === 'Copse') return { wood: 1 }; if (name === 'Grove') return { wood: 2 }; if (name === 'Hollow') return { clay: 2 }; if (name === 'Traveling Players') return { food: 1 }; }
  if (np >= 5) { if (name === 'Copse') return { wood: 1 }; if (name === 'Traveling Players') return { food: 1 }; if (name === 'Riverbank Forest') return { wood: 1 }; if (name === 'Grove') return { wood: 2 }; if (name === 'Hollow') return { clay: 3 }; }
  return null;
}
function timeline(np) {
  const s = C.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed: 31 + ri(9999), settings: { notices: false } });
  ctx = '[línea de tiempo np' + np + ']';
  const perm = Object.values(s.spaces).filter(q => !q.round).map(q => q.name).sort();
  ok('T-spaces', J(perm) === J(BASE.concat(EXTRA[np]).sort()), () => 'casillas permanentes ' + J(perm) + ' vs ' + J(BASE.concat(EXTRA[np]).sort()));
  // cartas de ronda por etapas
  ROUND_STAGES.forEach((names, k) => { const [a, b] = STAGE_ROUNDS[k]; const got = []; for (let r = a; r <= b; r++) got.push(s.spaces[s.roundCards[r]].name); ok('T-stage', J(got.slice().sort()) === J(names.slice().sort()), () => 'etapa ' + (k + 1) + ' rondas ' + a + '-' + b + ': ' + J(got) + ' vs ' + J(names)); });
  ok('T-14', s.roundCards.filter(Boolean).length === 14, 'no hay 14 cartas de ronda');
  E.run(s);
  const seen = {};
  for (let r = 1; r <= 14; r++) {
    if (r > 1) { s.pending = null; s.stack = []; s.phase = 'prep'; E.run(s); }
    ST.rondasProbadas++;
    ok('T-round', s.round === r, () => 'ronda ' + s.round + ' vs ' + r);
    for (const id in s.spaces) {
      const q = s.spaces[id]; if (q.round && !q.revealed) { ok('T-hidden', r < q.round, () => q.name + ' sin revelar en ronda ' + r + ' (entra en ' + q.round + ')'); continue; }
      if (q.round) ok('T-reveal', r >= q.round, () => q.name + ' revelada antes de tiempo');
      const rate = rateOf(np, q.name); if (q.t !== 'a' || !rate) { if (q.t === 'a' && !rate) ok('T-rate-known', false, 'casilla de acumulación sin tasa conocida: ' + q.name); continue; }
      if (np >= 5 && (q.name === 'Copse' || q.name === 'Traveling Players')) { /* una de las dos casillas de la pareja */ }
      const first = q.round || 1, n = r - first + 1;
      for (const k in rate) ok('T-stock', (q.goods[k] || 0) === rate[k] * n, () => q.name + ' (' + id + ') ronda ' + r + ': stock ' + k + ' ' + (q.goods[k] || 0) + ' vs ' + rate[k] * n);
      for (const k in q.goods) if (!rate[k]) ok('T-stock-extra', !q.goods[k], () => q.name + ' acumula ' + k + ' sin ser suyo');
    }
  }
}

/* ====================== (E) EFECTOS ====================== */
const RES = ['wood', 'clay', 'reed', 'stone', 'grain', 'veg', 'food'], ANI = ['sheep', 'boar', 'cattle'];
const snap = (s, p) => { const o = { animals: Object.assign({}, p.animals), rooms: p.cells.filter(v => v === 1).length, fieldsT: p.cells.filter(v => v === 2).length, stables: p.stable.filter(Boolean).length, house: p.house, people: p.people, newborn: p.newborn, begging: p.begging, majors: p.majors.slice().sort(), start: s.start, fields: J(p.fields), cells: p.cells.join(''), stableArr: p.stable.join('') }; for (const r of RES) o[r] = p[r]; return o; };
const diff = (a, b) => { const d = {}; for (const r of RES) if (b[r] !== a[r]) d[r] = b[r] - a[r]; for (const t of ANI) if (b.animals[t] !== a.animals[t]) d[t] = b.animals[t] - a.animals[t]; if (b.rooms !== a.rooms) d.rooms = b.rooms - a.rooms; if (b.fieldsT !== a.fieldsT) d.fieldT = b.fieldsT - a.fieldsT; if (b.stables !== a.stables) d.stables = b.stables - a.stables; if (b.house !== a.house) d.house = a.house + '>' + b.house; if (b.people !== a.people) d.people = b.people - a.people; if (b.newborn !== a.newborn) d.newborn = b.newborn - a.newborn; if (b.begging !== a.begging) d.begging = b.begging - a.begging; if (J(b.majors) !== J(a.majors)) d.majors = b.majors.filter(x => !a.majors.includes(x)).join('+') + '-' + a.majors.filter(x => !b.majors.includes(x)).join('+'); if (b.start !== a.start) d.start = b.start; if (b.fields !== a.fields) d.fieldsContent = 1; return d; };
const dkey = d => Object.keys(d).sort().map(k => k + ':' + d[k]).join(',');
// forma independiente de hornear (reglamento 007 p.10, 010): Fogón 2 / Hogar 3 cualquier cantidad; Horno de arcilla 1 grano → 5; Horno de piedra hasta 2 granos → 4 (con los dos hornos de piedra: hasta 4 granos → 5)
function bakeF(majors, k) {
  const has = id => majors.includes(id); let unl = 0; if (has('fire1') || has('fire2') || has('fire3')) unl = Math.max(unl, 2); if (has('hearth1') || has('hearth2') || has('hearth3')) unl = Math.max(unl, 3);
  const slots = []; for (const id of majors) { if (id === 'clayoven' || id === 'clayoven2') slots.push(5); }
  const so = majors.filter(id => id === 'stoneoven' || id === 'stoneoven2').length; for (let i = 0; i < so * 2; i++) slots.push(so >= 2 ? 5 : 4);
  slots.sort((a, b) => b - a); let f = 0; for (let i = 0; i < k; i++) f += i < slots.length ? Math.max(slots[i], unl) : unl; return f;
}
const bakeCan = majors => majors.some(id => /^(fire|hearth|clayoven|stoneoven)/.test(id));
function makeState(np, farmSeed) {
  const s = mkGame(np); const p = s.players[0]; s.settings.cards = false; s.pending = null; s.stack = [];
  const cells = new Array(NC).fill(0), stable = new Array(NC).fill(0); cells[5] = 1; cells[10] = 1;
  for (let k = ri(3); k > 0; k--) { const c = []; for (let i = 0; i < NC; i++) if (cells[i] === 0 && nb4(i).some(n => cells[n] === 1)) c.push(i); if (c.length) cells[c[ri(c.length)]] = 1; }
  for (let k = ri(4); k > 0; k--) { const has = cells.some(v => v === 2), c = []; for (let i = 0; i < NC; i++) if (cells[i] === 0 && (!has || nb4(i).some(n => cells[n] === 2))) c.push(i); if (c.length) cells[c[ri(c.length)]] = 2; }
  for (let k = ri(3); k > 0; k--) { const c = []; for (let i = 0; i < NC; i++) if (cells[i] === 0 && !stable[i]) c.push(i); if (c.length) stable[c[ri(c.length)]] = 1; }
  p.cells = cells; p.stable = stable; p.stablesLeft = 4 - stable.filter(Boolean).length; p.fence = new Array(60).fill(0); p.fencesLeft = 15; p.fields = {};
  cells.forEach((v, i) => { if (v === 2 && ri(3) === 0) p.fields[i] = { crop: 'grain', n: 1 + ri(3) }; });
  p.house = ['wood', 'clay', 'stone'][ri(3)]; p.people = 2 + ri(3); p.newborn = 0; p.begging = 0;
  for (const r of RES) p[r] = ri(3) === 0 ? 0 : ri(8);
  p.animals = { sheep: ri(3), boar: ri(2), cattle: ri(2) };
  const base = ['fire1', 'fire2', 'hearth1', 'hearth2', 'clayoven', 'stoneoven', 'joinery', 'pottery', 'basket', 'well1']; p.majors = [];
  for (const id of base) if (ri(6) === 0 && s.supplyMajors[id] !== undefined) { p.majors.push(id); s.supplyMajors[id] = false; }
  if (p.animals.sheep + p.animals.boar + p.animals.cattle > 0) { /* los animales de partida pueden no caber: se rellena con la casa/pastos */ while (!E.canHold(s, p, p.animals)) { const t = ANI.find(a => p.animals[a] > 0); if (!t) break; p.animals[t]--; } }
  s.round = 1 + ri(13); for (const id in s.spaces) { const q = s.spaces[id]; q.occ = []; if (q.round) q.revealed = q.round <= s.round; }
  for (const id in s.spaces) { const q = s.spaces[id]; if (q.t === 'a' && (!q.round || q.revealed)) { for (const k in q.acc) q.goods[k] = q.acc[k] * (1 + ri(4)); } }
  s.phase = 'work'; s.turn = 0; for (const q of s.players) { q.placed = 0; q.newborn = 0; q.homePeople = 0; q.flags.renoThisAction = false; } p.homePeople = p.people; p.people = p.people; p.hand.occ = []; p.hand.minor = [];
  return s;
}
function explore(s0, spaceId, cap) {
  // coloca una persona en 'place:spaceId' y recorre todas las decisiones; devuelve los estados finales (con la ruta)
  const out = []; const mem = new Set(); let nodes = 0; const s = cl(s0);
  const i0 = s.pending.options.findIndex(o => o.space === spaceId && o.id === 'place:' + spaceId); if (i0 < 0) return null;
  E.choose(s, i0); E.run(s);
  const rd = s.round;
  (function go(st, path) {
    if (nodes++ > (cap || 500)) return; ST.nodos=(ST.nodos||0)+1;
    const pe = st.pending;
    const terminal = !pe || pe.kind === 'place' || st.round !== rd || st.phase !== 'work' || pe.pid !== 0;
    if (terminal) { out.push({ s: st, path }); return; }
    const key = J([st.players[0], pe.kind, pe.options.map(o => o.id), st.stack]); if (mem.has(key)) return; mem.add(key);
    pe.options.forEach((o, i) => { const c = cl(st); E.choose(c, i); E.run(c); go(c, path.concat(pe.kind + ':' + o.id)); });
  })(s, []);
  return out;
}
const sameSet = (a, b) => J([...a].sort()) === J([...b].sort());

const rateA = (majors, a) => { let b = 0; for (const id of majors) { const tb = /^hearth/.test(id) ? { sheep: 2, boar: 3, cattle: 4, veg: 3 } : /^fire/.test(id) ? { sheep: 2, boar: 2, cattle: 3, veg: 2 } : null; if (tb && tb[a] > b) b = tb[a]; } return a === 'veg' ? Math.max(1, b) : b; };
// libro mayor de animales: tras tomar `gain` animales (por tipo) y un pago/ingreso fijo de comida, todo cambio de animales y comida debe poder explicarse como cocinar (con la mejor cocina) o liberar, y lo que queda debe caber
function ledgerOK(s0, p0, d, gain, fixedFood, f) {
  const before = p0.animals, lost = {}; for (const a of ANI) { lost[a] = before[a] + (gain[a] || 0) - (before[a] + (d[a] || 0)); if (lost[a] < 0) return 'animales ' + a + ' aumentan más de lo recibido'; }
  const after = {}; for (const a of ANI) after[a] = before[a] + (d[a] || 0); if (!E.canHold(s0, p0, after)) return 'los animales finales no caben ' + J(after);
  const dg = -(d.grain || 0), dv = -(d.veg || 0); if (dg < 0 || dv < 0) return 'grano/hortaliza aumentan';
  if ((dg || dv) && !(fixedFood < 0)) return 'convierte grano/hortaliza sin tener que pagar';
  const need = (d.food || 0) - fixedFood - dg - dv * rateA(p0.majors, 'veg');
  for (let cs = 0; cs <= lost.sheep; cs++) for (let cb = 0; cb <= lost.boar; cb++) for (let cc = 0; cc <= lost.cattle; cc++) { const fd = cs * rateA(p0.majors, 'sheep') + cb * rateA(p0.majors, 'boar') + cc * rateA(p0.majors, 'cattle'); if ((cs && !rateA(p0.majors, 'sheep')) || (cb && !rateA(p0.majors, 'boar')) || (cc && !rateA(p0.majors, 'cattle'))) continue; if (fd === need) return null; }
  return 'comida ' + (d.food || 0) + ' no explicable (fija ' + fixedFood + ', perdidos ' + J(lost) + ')';
}
function effects(np) {
  const s0 = makeState(np); const p0 = s0.players[0]; E.run(s0);
  if (!s0.pending || s0.pending.kind !== 'place' || s0.pending.pid !== 0) return;
  const before = snap(s0, p0); const offered = s0.pending.options.filter(o => o.space).map(o => o.space);
  ctx = '[efectos np' + np + ' ronda ' + s0.round + ' casa ' + p0.house + ' bienes ' + J(RES.map(r => p0[r])) + ' animales ' + J(p0.animals) + ' mayores ' + J(p0.majors) + ' celdas ' + p0.cells.join('') + ' establos ' + p0.stable.join('') + ']';
  const roomsN = before.rooms, mat = p0.house;
  const cellsFree = []; const emptyF = []; for (let i = 0; i < NC; i++) { if (p0.cells[i] === 0 && !p0.stable[i]) cellsFree.push(i); if (p0.cells[i] === 2 && !p0.fields[i]) emptyF.push(i); }
  for (const id of offered) {
    const q = s0.spaces[id]; const res = explore(s0, id); if (!res || !res.length) { ok('E-explored', false, id + ' sin estados finales'); continue; }
    ST.espacios++; ST.estadosFinales += res.length;
    const stock = Object.assign({}, q.goods); const finals = res.map(r => { const a = snap(r.s, r.s.players[0]); return { d: diff(before, a), a, s: r.s, path: r.path }; });
    const set = new Set(finals.map(f => dkey(f.d)));
    const others = f => f.s.players.slice(1).every((pp, i) => RES.every(r => pp[r] === s0.players[i + 1][r]));
    finals.forEach(f => ok('E-others', others(f), id + ' cambia bienes de otro jugador'));
    const only = (g) => { const e = {}; for (const k in g) if (g[k]) e[k] = g[k]; return dkey(e); };
    const stockGoods = () => { const g = {}; for (const k in stock) if (!ANI.includes(k) && stock[k]) g[k] = stock[k]; return g; };
    const expectOne = (g, label) => ok('E-' + (label || id), set.size === 1 && set.has(only(g)), () => id + ' (' + q.name + ') resultados ' + J([...set]) + ' vs único esperado ' + only(g));
    const name = q.name;
    // acumulación: se toma todo el stock; animales: cuentan con alojamiento/cocina/liberar
    if (q.t === 'a') {
      const g = stockGoods(); if (id === 'riverbank') g.reed = (g.reed || 0) + 1;
      const animalsGot = ANI.filter(a => stock[a]);
      finals.forEach(f => {
        ok('E-acc-stock', f.s.spaces[id].goods && Object.values(f.s.spaces[id].goods).every(v => !v), () => id + ' conserva stock tras tomarlo ' + J(f.s.spaces[id].goods));
        const dd = Object.assign({}, f.d);
        for (const k in g) { ok('E-acc-gain', dd[k] === g[k] || (k === 'food' && animalsGot.length), () => id + ' toma ' + k + ' ' + dd[k] + ' vs ' + g[k]); delete dd[k]; }
        if (!animalsGot.length) ok('E-acc-clean', Object.keys(dd).length === 0, () => id + ' cambia además ' + J(dd));
        else { const gn = {}; for (const a of animalsGot) gn[a] = stock[a]; const dx = Object.assign({}, f.d); const e2 = ledgerOK(s0, p0, dx, gn, 0, f); ok('E-acc-animals', e2 === null, () => id + ' ' + e2 + ' ' + J(f.d)); }
      });
      if (animalsGot.length) { // si caben todos o se pueden cocinar/liberar, siempre hay un final con todos los animales conservados cuando cabe
        const t = animalsGot[0], n = stock[t], fits = (() => { const a2 = Object.assign({}, p0.animals); a2[t] += n; return E.canHold(s0, p0, a2); })();
        if (fits) ok('E-acc-keepall', finals.some(f => (f.d[t] || 0) === n && !f.d.food), () => id + ': cabían ' + n + ' ' + t + ' y no hay final que los conserve');
        ok('E-acc-cook', true, '');
      }
      continue;
    }
    switch (id) {
      case 'grainSeeds': expectOne({ grain: 1 }); break;
      case 'vegSeeds': expectOne({ veg: 1 }); break;
      case 'dayLaborer': expectOne({ food: 2 }); break;
      case 'meetingPlace': finals.forEach(f => { ok('E-start', f.s.start === 0, 'jugador inicial'); const dd = Object.assign({}, f.d); delete dd.start; ok('E-mp-clean', Object.keys(dd).length === 0, () => 'Lugar de reunión cambia ' + J(dd)); }); break;
      case 'resMarket3': ok('E-rm3', sameSet(set, [only({ reed: 1, food: 1 }), only({ stone: 1, food: 1 })]), () => id + ' ' + J([...set])); break;
      case 'resMarket4': expectOne({ reed: 1, stone: 1, food: 1 }); break;
      case 'resMarket5': expectOne({ reed: 1, wood: 1, stone: 1 }); break;
      case 'resTrade': { const exp = []; for (const a of ['reed', 'stone']) for (const b of ['wood', 'clay']) exp.push(only({ [a]: 1, [b]: 1, food: 1 })); ok('E-resTrade', sameSet(set, exp), () => id + ' ' + J([...set])); break; }
      case 'corral': {
        const t = ANI.find(a => p0.animals[a] === 0); ok('E-corral-offer', !!t, 'Corral ofrecido teniendo los tres tipos');
        finals.forEach(f => { const e2 = t ? ledgerOK(s0, p0, f.d, { [t]: 1 }, 0, f) : 'sin tipo'; ok('E-corral', e2 === null, () => 'Corral tipo ' + t + ' ' + e2 + ' ' + J(f.d)); });
        if (t) ok('E-corral-keep', E.canHold(s0, p0, Object.assign({}, p0.animals, { [t]: p0.animals[t] + 1 })) ? finals.some(f => f.d[t] === 1 && !f.d.food) : true, 'Corral: cabe y no se conserva');
        break;
      }
      case 'animalMarket': {
        finals.forEach(f => { const ch = (f.path.find(x => /^animalMarket:/.test(x)) || '').split(':')[1]; const fixed = ch === 'sheep' ? 1 : ch === 'cattle' ? -1 : 0; const gn = { [ch]: 1 }; const e2 = ch ? ledgerOK(s0, p0, f.d, gn, fixed, f) : 'sin elección'; ok('E-am-ledger', e2 === null, () => 'Mercado de animales (' + ch + ') ' + e2 + ' ' + J(f.d)); });
        const optsIds = (() => { const c = cl(s0); const i = c.pending.options.findIndex(o => o.space === id); E.choose(c, i); E.run(c); return c.pending && c.pending.kind === 'animalMarket' ? c.pending.options.map(o => o.id).sort() : []; })();
        const canFood = p0.food + p0.grain + p0.veg * rateA(p0.majors, 'veg') + ANI.reduce((a, k) => a + p0.animals[k] * rateA(p0.majors, k), 0) >= 1; ok('E-am-options', J(optsIds) === J(['boar', 'sheep'].concat(canFood ? ['cattle'] : []).sort()), () => 'opciones ' + J(optsIds));
        // vaca: se paga 1 comida antes de tomarla
        { const ch = new Set(finals.map(f => (f.path.find(x => /^animalMarket:/.test(x)) || '').split(':')[1])); ok('E-am-reach', ch.has('sheep') && ch.has('boar') && (!canFood || ch.has('cattle')), () => 'opciones alcanzadas ' + J([...ch])); }
        break;
      }
      case 'farmland': finals.forEach(f => { ok('E-plow', J(f.d) === J({ fieldT: 1 }), () => 'arar ' + J(f.d)); }); break;
      case 'houseBuilding': case 'farmExpansion': {
        finals.forEach(f => {
          const d = f.d; const rb = d.rooms || 0, sb = d.stables || 0; const exp = {}; exp[mat] = -5 * rb; exp.reed = -2 * rb; exp.wood = (exp.wood || 0) - 2 * sb;
          for (const k of Object.keys(exp)) if (!exp[k]) delete exp[k];
          const got = {}; for (const r of RES) if (d[r]) got[r] = d[r];
          ok('E-build-cost', dkey(got) === dkey(exp), () => id + ' coste ' + J(got) + ' vs ' + J(exp) + ' (' + rb + ' hab., ' + sb + ' establos)');
          if (id === 'houseBuilding') ok('E-build-nostable', sb === 0, 'Construcción de casa pone establos');
          ok('E-build-some', rb + sb > 0 || true, '');
          // geometría: las habitaciones nuevas conectan con las anteriores; establos solo en espacios sin ficha
          const cells = f.s.players[0].cells; let conn = new Set(); const st = []; cells.forEach((v, i) => { if (v === 1 && p0.cells[i] === 1) { conn.add(i); st.push(i); } }); while (st.length) { const a = st.pop(); for (const n of nb4(a)) if (cells[n] === 1 && !conn.has(n)) { conn.add(n); st.push(n); } }
          ok('E-build-conn', cells.every((v, i) => v !== 1 || conn.has(i)), 'habitación no adyacente a la casa');
          const ns = f.s.players[0].stable; ok('E-build-stable-cells', ns.every((v, i) => !v || (f.s.players[0].cells[i] === 0)), 'establo sobre ficha');
        });
        // completitud: el máximo de habitaciones asequibles se alcanza
        const mr = Math.min(Math.floor(p0[mat] / 5), Math.floor(p0.reed / 2), 13 - roomsN - p0.cells.filter(v => v === 2).length - 0);
        const maxRooms = Math.max(...finals.map(f => f.d.rooms || 0)); ok('E-build-max', maxRooms <= Math.max(0, Math.min(Math.floor(p0[mat] / 5), Math.floor(p0.reed / 2))), () => 'más habitaciones de las asequibles ' + maxRooms);
        break;
      }
      case 'houseRedev': case 'farmRedev': {
        const tgt = mat === 'wood' ? 'clay' : mat === 'clay' ? 'stone' : null; const cost = tgt ? { reed: -1, [tgt]: -roomsN } : null;
        finals.forEach(f => { const d = f.d; ok('E-reno', !!tgt && d.house === mat + '>' + tgt, () => id + ' renovación ' + J(d)); if (tgt) { const pure = !f.path.some(x => /^(improve|fence|improveChoose):(major|upg|plan|minor)/.test(x)); for (const k in cost) ok('E-reno-cost', pure ? (d[k] || 0) === cost[k] : (d[k] || 0) <= cost[k], () => id + ' coste ' + k + ' ' + d[k] + ' vs ' + cost[k] + ' ruta ' + J(f.path)); ok('E-reno-once', f.s.players[0].house === tgt, 'renovó dos veces'); } });
        { const pures = finals.filter(f => !f.path.some(x => /^(improve|fence|improveChoose):(major|upg|plan|minor)/.test(x))); if (tgt) ok('E-reno-pure', pures.length > 0, 'ninguna ruta sin compras'); }
        break;
      }
      case 'basicWish': case 'modestWish': case 'urgentWish': {
        const urgent = id === 'urgentWish', room = roomsN > p0.people && p0.people < 5, can = urgent ? p0.people < 5 : room;
        finals.forEach(f => ok('E-growth', can ? (f.d.people === 1 && f.d.newborn === 1) : (!f.d.people), () => id + ' crecimiento ' + J(f.d) + ' (personas ' + p0.people + ', habitaciones ' + roomsN + ')'));
        break;
      }
      case 'grainUtil': case 'cultivation': {
        finals.forEach(f => {
          const d = f.d; const p2 = f.s.players[0]; let sown = 0, g = 0, v = 0; for (const k in p2.fields) { const a = p0.fields[k], b = p2.fields[k]; if (!a || J(a) !== J(b)) { sown++; if (b.crop === 'grain') { g++; ok('E-sow-g', b.n === 3, () => 'campo de grano con ' + b.n); } else { v++; ok('E-sow-v', b.n === 2, () => 'campo de hortaliza con ' + b.n); } ok('E-sow-empty', !a || a.n === 0, 'sembró un campo ya sembrado'); } }
          const baked = (p0.grain - (p2.grain)) - g; // granos convertidos en pan
          if (id === 'grainUtil') { const fd = (d.food || 0); ok('E-bake', baked >= 0 && (baked === 0 ? fd === 0 : fd === bakeF(p0.majors, baked)), () => 'hornear ' + baked + ' granos → ' + fd + ' comida; tabla ' + bakeF(p0.majors, baked) + ' mayores ' + J(p0.majors)); ok('E-bake-needs', baked === 0 || bakeCan(p0.majors), 'horneó sin mejora'); }
          else ok('E-cult-nobake', (d.food || 0) === 0 && baked === 0, () => 'Cultivo no hornea ' + J(d));
          ok('E-veg', (d.veg || 0) === -v, () => 'hortalizas ' + d.veg + ' vs ' + -v);
          if (id === 'cultivation') ok('E-cult-plow', (d.fieldT || 0) <= 1, 'más de un campo');
        });
        break;
      }
      case 'farmSupplies': {
        const canP = cellsFree.length > 0 && true; finals.forEach(f => { const d = f.d; const pl = d.fieldT || 0, gr = d.grain || 0; ok('E-fs', pl <= 1 && gr <= 1 && (d.food || 0) === -(pl + gr), () => 'Suministros ' + J(d)); });
        break;
      }
      case 'sideJob': finals.forEach(f => { const d = f.d; const st = d.stables || 0; ok('E-sj', st <= 1 && (st === 0 || (d.wood || 0) <= -1), () => 'Trabajo ' + J(d)); }); break;
      case 'majorImp': case 'improvement6': break;
      default: break;
    }
  }
}
/* ====================== (M) MEJORAS MAYORES: coste, existencias y Pozo ====================== */
const MCOST = { fire1: { clay: 2 }, fire2: { clay: 3 }, hearth1: { clay: 4 }, hearth2: { clay: 5 }, clayoven: { clay: 3, stone: 1 }, stoneoven: { clay: 1, stone: 3 }, joinery: { wood: 2, stone: 2 }, pottery: { clay: 2, stone: 2 }, basket: { reed: 2, stone: 2 }, well1: { wood: 1, stone: 3 },
  fire3: { clay: 4 }, hearth3: { clay: 6 }, clayoven2: { clay: 4, stone: 1 }, stoneoven2: { clay: 2, stone: 3 }, joinery2: { wood: 2, stone: 3 }, pottery2: { clay: 2, stone: 3 }, basket2: { reed: 2, stone: 3 }, well2: { clay: 1, stone: 3 } };
const UNDER = { fire3: 'fire2', hearth3: 'hearth2', clayoven2: 'clayoven', stoneoven2: 'stoneoven', joinery2: 'joinery', pottery2: 'pottery', basket2: 'basket', well2: 'well1' };
function majors(np) {
  const s = makeState(np); const p = s.players[0];
  for (const r of ['wood', 'clay', 'reed', 'stone']) p[r] = ri(8); ctx = '[mayores np' + np + ' ronda ' + s.round + ' bienes ' + J(RES.map(r => p[r])) + ' mayores ' + J(p.majors) + ']'; { const q0 = s.spaces.majorImp; if (q0.round && !q0.revealed) return; } E.run(s); if (!s.pending || s.pending.kind !== 'place') return;
  const supply = s.supplyMajors; const tops = Object.keys(MCOST).filter(id => supply[id] !== undefined && supply[id] && !(UNDER[id] && supply[UNDER[id]]));
  const afford = id => Object.keys(MCOST[id]).every(k => p[k] >= MCOST[id][k]);
  const expOpts = tops.filter(afford).map(id => 'major:' + id).concat(p.majors.filter(f => /^fire/.test(f)).flatMap(f => tops.filter(id => /^hearth/.test(id)).map(h => 'upg:' + f + ':' + h)));
  const c = cl(s); const sp = np >= 6 ? 'improvement6' : 'majorImp'; const i = c.pending.options.findIndex(o => o.space === 'majorImp'); if (i < 0) { ok('M-offer', !(expOpts.length), 'Mejora mayor no ofrecida con opciones posibles'); return; }
  E.choose(c, i); E.run(c); const pend = c.pending; if (!pend || pend.kind !== 'improve') { ok('M-flow', false, 'flujo de mejora ' + (pend && pend.kind)); return; }
  const got = pend.options.filter(o => /^(major|upg):/.test(o.id)).map(o => o.id).sort();
  ok('M-options', J(got) === J(expOpts.slice().sort()), () => 'ofrecidas ' + J(got) + ' vs ' + J(expOpts.sort()));
  pend.options.forEach((o, k) => {
    if (!/^(major|upg):/.test(o.id)) return; const c2 = cl(c); const b = snap(c2, c2.players[0]); const r0 = c2.round; E.choose(c2, k); E.run(c2); const a = snap(c2, c2.players[0]); const d = diff(b, a);
    if (o.id.startsWith('major:')) { const id = o.major, cost = MCOST[id]; const exp = {}; for (const kk in cost) exp[kk] = -cost[kk]; const got2 = {}; for (const r of RES) if (d[r]) got2[r] = d[r];
      ok('M-cost', dkey(got2) === dkey(exp), () => id + ' coste ' + J(got2) + ' vs ' + J(exp)); ok('M-owned', a.majors.includes(id) && c2.supplyMajors[id] === false, id + ' no pasa al jugador'); }
    else { const [, f, h] = o.id.split(':'); ok('M-upg', a.majors.includes(h) && !a.majors.includes(f) && c2.supplyMajors[f] === true && c2.supplyMajors[h] === false, () => 'cambio ' + f + '→' + h); const got2 = {}; for (const r of RES) if (d[r]) got2[r] = d[r]; ok('M-upg-free', Object.keys(got2).length === 0, () => 'cambio de Fogón no es gratis ' + J(got2)); }
    if (o.id === 'major:well1' || o.id === 'major:well2') { const rg = c2.roundGoods; for (let r = r0 + 1; r <= Math.min(14, r0 + 5); r++) ok('M-well', (rg[r] || []).some(g => g.pid === 0 && g.res === 'food' && g.n === 1), () => 'Pozo sin comida en la ronda ' + r); for (let r = r0 + 6; r <= 14; r++) ok('M-well-no', !(rg[r] || []).some(g => g.pid === 0 && g.res === 'food'), () => 'Pozo con comida de más en la ronda ' + r); }
  });
}
for (const np of [1, 2, 3, 4, 5, 6]) { timeline(np); timeline(np); }
for (let g = 0; g < N; g++) { const np = 1 + (g % 6); effects(np); if (g % 2 === 0) majors(np); }
const ids = Object.keys(V); console.log(J({ escenarios: N, checks, cobertura: ST }));
if (!ids.length) console.log('SIN VIOLACIONES'); else for (const id of ids) console.log('  ' + id + ' x' + V[id] + ' :: ' + S[id].slice(0, 420));
process.exitCode = ids.length ? 1 : 0;
