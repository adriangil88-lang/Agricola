'use strict';
/* ORÁCULO 9 — GEOMETRÍA EXHAUSTIVA de la granja (modelo independiente, por máscaras de bits y flood-fill propio).
   A diferencia de los oráculos 1-8 (partidas completas y sondas puntuales), este oráculo genera miles de granjas aleatorias legales y, para cada una,
   ENUMERA POR FUERZA BRUTA los 2^15 subconjuntos de espacios y calcula, solo con las frases del reglamento (007 p.8 «Fencing», p.8-9 «Cultivation» y «Building stables»; 008 «Farm and Farmyard Board»),
   qué se puede hacer. Luego compara con lo que OFRECE el motor y con lo que OCURRE al aplicarlo:
   (F) Vallas: «las vallas solo se construyen si crean un pasto totalmente cercado; el primer pasto en cualquier sitio con espacios vacíos y contiguos; los siguientes adyacentes a uno existente;
       subdividir un pasto existente; cada valla nueva cuesta 1 madera; las vallas compartidas no se pagan dos veces; el borde de habitaciones/campos NO cuenta como valla; 15 vallas máximo;
       no se pueden demoler». Oferta del motor == conjunto independiente (celdas y coste) y efecto de aplicar cada plan (vallas, madera, pastos resultantes).
   (P) Arar: primer campo en un espacio vacío (sin ficha, sin establo, sin vallar); los siguientes adyacentes a un campo.
   (R) Habitaciones: espacio vacío adyacente a una habitación. (S) Establos: como máximo uno por espacio, no sobre ficha, 4 en total, 2 madera cada uno.
   (G) Consistencia de la numeración de aristas del motor (cada arista interior pertenece a exactamente 2 espacios; las del borde a 1).
   Uso: node tests/oracle9.js <granjas> [semilla]    (MUT=fence|plow|room|stable|cost|adj|border|cap|feed|breed|fire|score|avail para pruebas de mutación) */
const MUT = process.env.MUT || '';
const fs = require('fs'), path = require('path');
let E;
if (MUT) {
  let src = fs.readFileSync(path.resolve(__dirname, '../src/engine.js'), 'utf8'); const rep = (a, b) => { if (!src.includes(a)) throw new Error('mut: ' + a); src = src.replace(a, b); };
  if (MUT === 'plow') rep('function freeCell(p, ps, i) { return p.cells[i] === 0 && !p.stable[i] && !cellFenced(p, ps, i); }', 'function freeCell(p, ps, i) { return p.cells[i] === 0 && !cellFenced(p, ps, i); }');
  if (MUT === 'room') rep('nbrs(i).some(n => p.cells[n] === 1)) out.push(i); return out; }', 'nbrs(i).some(n => p.cells[n] === 1 || p.cells[n] === 2)) out.push(i); return out; }');
  if (MUT === 'stable') rep('function stableCells(p) { const out = []; for (let i = 0; i < NC; i++) if (p.cells[i] === 0 && !p.stable[i]) out.push(i); return out; }', 'function stableCells(p) { const out = []; for (let i = 0; i < NC; i++) if (p.cells[i] === 0) out.push(i); return out; }');
  if (MUT === 'adj') rep("if (noneIn && hasPasture) { if (!set.some(c => nbrs(c).some(n => pastureOf[n] !== undefined))) return null; }", '');
  if (MUT === 'cost') rep('if (need.size > 0 && need.size <= limit) res.push({ cells: set.slice().sort((a, b) => a - b), edges: [...need], cost: need.size });', 'if (need.size > 0 && need.size <= limit) res.push({ cells: set.slice().sort((a, b) => a - b), edges: [...need], cost: need.size + (need.size > 3 ? 1 : 0) });');
  if (MUT === 'cap') rep('cap: reg.length * 2 * Math.pow(2, ns)', 'cap: reg.length * 2 * (1 + ns)');
  if (MUT === 'feed') rep('(p.people - p.newborn) * adult + p.newborn * 1', '(p.people - p.newborn) * adult + p.newborn * 2');
  if (MUT === 'breed') rep('if (!maximal.length) { s.stack.pop(); return; }\n    if (maximal.length === 1)', 'if (!maximal.length) { s.stack.pop(); return; }\n    if (maximal.length === 1 && false)');
  if (MUT === 'fire') rep('hearth1: { name: \'Cooking Hearth\', cost: { clay: 4 }, pts: 1, cook: { veg: 3, sheep: 2, boar: 3, cattle: 4 }', 'hearth1: { name: \'Cooking Hearth\', cost: { clay: 4 }, pts: 1, cook: { veg: 3, sheep: 2, boar: 2, cattle: 4 }');
  if (MUT === 'score') rep('R.veg = veg === 0 ? -1 : Math.min(4, veg);', 'R.veg = veg === 0 ? -1 : Math.min(5, veg);');
  if (MUT === 'avail') rep("case 'basicWish': case 'modestWish': return canFamilyGrow(s, p, false);", "case 'basicWish': case 'modestWish': return p.people < 5;");
  if (MUT === 'border') rep('side(E.n, r > 0, a - COLS); side(E.s, r < ROWS - 1, a + COLS);', 'side(E.n, r > 0, a - COLS);');
  if (MUT === 'fence') rep('const limit = Math.min(maxCost, p.fencesLeft, free ? 99 : fenceMat(s, p) + (extra || 0));', 'const limit = Math.min(maxCost, 99, free ? 99 : fenceMat(s, p) + (extra || 0));');
  const tmp = path.resolve(__dirname, '../src/_engine_mut9.js'); fs.writeFileSync(tmp, src); E = require(tmp); process.on('exit', () => { try { fs.unlinkSync(tmp); } catch (e) { } });
} else E = require('../src/engine.js');
const C = require('../src/cards.js');
// C.newGame carga el motor normal; para mutaciones se usa el motor mutado solo para el estado de juego (newGame propio)
const newGame = o => C.newGame(o);
const N = +process.argv[2] || 600; let seed = +process.argv[3] || 9100;
const ROWS = 3, COLS = 5, NC = 15, J = JSON.stringify;
const V = {}, S = {}; let checks = 0, ctx = ''; const ST = { farmsConPasto: 0, planesLegales: 0, subdivisiones: 0, planesAplicados: 0, nodosAlimentar: 0, criaPregunta: 0, criaAuto: 0, capacidades: 0, casillasProbadas: 0 };
const ok = (id, c, msg) => { checks++; if (!c) { V[id] = (V[id] || 0) + 1; if (!S[id]) S[id] = ctx + ' ' + (typeof msg === 'function' ? msg() : msg); } };
let x0 = seed >>> 0; const rnd = () => { x0 |= 0; x0 = x0 + 0x6D2B79F5 | 0; let z = Math.imul(x0 ^ x0 >>> 15, 1 | x0); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
const ri = n => Math.floor(rnd() * n);

/* ---------- modelo independiente del tablero ---------- */
const rcO = i => [Math.floor(i / COLS), i % COLS];
const nb4 = i => { const [r, c] = rcO(i), o = []; if (r > 0) o.push(i - COLS); if (r < ROWS - 1) o.push(i + COLS); if (c > 0) o.push(i - 1); if (c < COLS - 1) o.push(i + 1); return o; };
// clave de arista independiente: 'h<fila>,<col>' (horizontal sobre la fila) / 'v<fila>,<col>' (vertical a la izquierda de la columna)
const sideKey = (i, side) => { const [r, c] = rcO(i); return side === 'n' ? 'h' + r + ',' + c : side === 's' ? 'h' + (r + 1) + ',' + c : side === 'w' ? 'v' + r + ',' + c : 'v' + r + ',' + (c + 1); };
const sidesOf = i => ['n', 's', 'w', 'e'].map(sd => sideKey(i, sd));
const ALLKEYS = new Set(); for (let i = 0; i < NC; i++) sidesOf(i).forEach(k => ALLKEYS.add(k));
const neighborAcross = (i, side) => { const [r, c] = rcO(i); const rr = r + (side === 'n' ? -1 : side === 's' ? 1 : 0), cc = c + (side === 'w' ? -1 : side === 'e' ? 1 : 0); return rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS ? -1 : rr * COLS + cc; };
const ENG = {}; // clave → índice del motor, derivado de cellEdges y verificado
function buildEdgeMap() {
  let inj = true; const used = new Map();
  for (let i = 0; i < NC; i++) { const ed = E.cellEdges(i); for (const sd of ['n', 's', 'w', 'e']) { const k = sideKey(i, sd), e = ed[sd]; if (ENG[k] === undefined) ENG[k] = e; else ok('G-shared', ENG[k] === e, () => 'arista compartida ' + k + ' con índices distintos'); } }
  for (const k of ALLKEYS) { const e = ENG[k]; if (used.has(e)) { inj = false; } used.set(e, k); }
  ok('G-inject', inj, 'dos aristas distintas con el mismo índice'); ok('G-count', ALLKEYS.size === 38, () => 'nº aristas ' + ALLKEYS.size);
  for (const k of ALLKEYS) { let n = 0; for (let i = 0; i < NC; i++) if (sidesOf(i).includes(k)) n++; const border = (() => { for (let i = 0; i < NC; i++) for (const sd of ['n', 's', 'w', 'e']) if (sideKey(i, sd) === k && neighborAcross(i, sd) < 0) return true; return false; })(); ok('G-pairs', n === (border ? 1 : 2), () => k + ' pertenece a ' + n + ' espacios'); }
  ok('G-fits', Math.max(...Object.values(ENG)) < 60, 'índices de arista fuera de rango plausible');
}
// pastos de un tablero {cells, fence:Set(keys)} → lista de máscaras
function pastureMasks(cells, fence) {
  const seen = new Array(NC).fill(false), out = [];
  for (let i = 0; i < NC; i++) {
    if (seen[i] || cells[i] !== 0) continue; const st = [i]; seen[i] = true; let m = 0, open = false;
    while (st.length) { const a = st.pop(); m |= 1 << a;
      for (const sd of ['n', 's', 'w', 'e']) { if (fence.has(sideKey(a, sd))) continue; const nb = neighborAcross(a, sd); if (nb < 0 || cells[nb] !== 0) { open = true; continue; } if (!seen[nb]) { seen[nb] = true; st.push(nb); } } }
    if (!open) out.push(m);
  }
  return out;
}
const bits = m => { const o = []; for (let i = 0; i < NC; i++) if (m >> i & 1) o.push(i); return o; };
function connected(m) { if (!m) return false; const first = Math.log2(m & -m) | 0; let seen = 1 << first, st = [first]; while (st.length) { const a = st.pop(); for (const n of nb4(a)) if ((m >> n & 1) && !(seen >> n & 1)) { seen |= 1 << n; st.push(n); } } return seen === m; }
const boundaryKeys = m => { const o = new Set(); for (const a of bits(m)) for (const sd of ['n', 's', 'w', 'e']) { const nb = neighborAcross(a, sd); if (nb < 0 || !(m >> nb & 1)) o.add(sideKey(a, sd)); } return o; };
// todos los pastos nuevos posibles de UN paso (independiente): devuelve Map clave 'celdas' → {edges:[keys], cost}
function legalSteps(cells, fence, limit) {
  const past = pastureMasks(cells, fence); const union = past.reduce((a, b) => a | b, 0); let zero = 0; for (let i = 0; i < NC; i++) if (cells[i] === 0) zero |= 1 << i;
  const out = new Map();
  for (let m = zero; m > 0; m = (m - 1) & zero) {
    if (!connected(m)) continue;
    let valid = false;
    if (!(m & union)) { if (!past.length) valid = true; else { for (const a of bits(m)) if (nb4(a).some(n => union >> n & 1)) { valid = true; break; } } }
    else { for (const q of past) if ((m & q) === m && m !== q) { valid = true; break; } }
    if (!valid) continue;
    const need = [...boundaryKeys(m)].filter(k => !fence.has(k)); if (!need.length || need.length > limit) continue;
    out.set(bits(m).join(','), { edges: need, cost: need.length, mask: m });
  }
  return out;
}
/* ---------- generación de granjas legales (con reglas propias) ---------- */
function genFarm() {
  const cells = new Array(NC).fill(0), stable = new Array(NC).fill(0), fence = new Set();
  cells[5] = 1; cells[10] = 1;
  const extraRooms = ri(4); for (let k = 0; k < extraRooms; k++) { const c = []; for (let i = 0; i < NC; i++) if (cells[i] === 0 && nb4(i).some(n => cells[n] === 1)) c.push(i); if (c.length) cells[c[ri(c.length)]] = 1; }
  const nf = ri(6); for (let k = 0; k < nf; k++) { const c = []; const has = cells.some(v => v === 2); for (let i = 0; i < NC; i++) if (cells[i] === 0 && (!has || nb4(i).some(n => cells[n] === 2))) c.push(i); if (c.length) cells[c[ri(c.length)]] = 2; }
  const np = ri(4);
  for (let k = 0; k < np; k++) { const st = legalSteps(cells, fence, 15 - fence.size); const keys = [...st.keys()]; if (!keys.length) break; const pick = st.get(keys[ri(keys.length)]); if (fence.size + pick.edges.length > 15) continue; pick.edges.forEach(e => fence.add(e)); }
  const ns = ri(5); for (let k = 0; k < ns; k++) { const c = []; for (let i = 0; i < NC; i++) if (cells[i] === 0 && !stable[i]) c.push(i); if (c.length) stable[c[ri(c.length)]] = 1; }
  return { cells, stable, fence };
}
const pastureCellKeys = (masks) => masks.map(m => bits(m).join(',')).sort().join('|');
function newState(farm, wood, extra) {
  const s = newGame({ players: [{ name: 'A' }, { name: 'B' }], seed: 5, settings: { notices: false, cards: false } }); E.run(s);
  const p = s.players[0]; p.cells = farm.cells.slice(); p.stable = farm.stable.slice(); p.fence = new Array(60).fill(0); farm.fence.forEach(k => p.fence[ENG[k]] = 1);
  p.fencesLeft = 15 - farm.fence.size; p.stablesLeft = 4 - farm.stable.filter(Boolean).length; p.wood = wood; p.clay = 0; p.reed = 0; p.stone = 0; p.fields = {}; if (extra) extra(s, p);
  s.pending = null; return s;
}
function engFenceFence(p) { return new Set(Object.keys(ENG).filter(k => p.fence[ENG[k]])); }


/* ---------- (A) capacidad de animales: reglamento p.8 «Each pasture can only hold a single type of animal and up to 2 animals of that type for each farmyard space it covers; a stable doubles the capacity;
   a stable outside of a pasture holds exactly 1 animal; you can hold exactly 1 animal of any type in your house as your pet». Fuerza bruta: 4^k asignaciones de tipo a los k pastos. */
function capModel(farm) {
  const past = pastureMasks(farm.cells, farm.fence); let union = 0; const caps = past.map(m => { union |= m; let st = 0; for (const a of bits(m)) st += farm.stable[a]; return bits(m).length * 2 * Math.pow(2, st); });
  let singles = 1; for (let i = 0; i < NC; i++) if (farm.stable[i] && !(union >> i & 1)) singles++;
  return { caps, singles };
}
function feasible(model, need) { // need = [sheep, boar, cattle]
  const k = model.caps.length; const tot = 4 ** k;
  for (let code = 0; code < tot; code++) {
    const cap = [0, 0, 0]; let c = code; for (let i = 0; i < k; i++) { const t = c % 4; c = (c - t) / 4; if (t < 3) cap[t] += model.caps[i]; }
    let over = 0; for (let t = 0; t < 3; t++) over += Math.max(0, need[t] - cap[t]); if (over <= model.singles) return true;
  }
  return false;
}
function capacityChecks(farm) {
  const s = newState(farm, 0); const p = s.players[0]; const model = capModel(farm);
  if (model.caps.length > 7) return;
  for (let q = 0; q < 14; q++) {
    const mx = [4, 12, 30][ri(3)]; const need = [ri(mx), ri(mx), ri(mx)]; if (ri(3) === 0) need[ri(3)] = 0;
    ST.capacidades++; const exp = feasible(model, need), a = E.assign(s, p, { sheep: need[0], boar: need[1], cattle: need[2] });
    ok('A-canHold', !!a === exp, () => 'capacidad ' + J(need) + ' motor ' + !!a + ' vs ' + exp + ' (pastos ' + J(model.caps) + ', sueltos ' + model.singles + ')');
    ok('A-canHold2', E.canHold(s, p, { sheep: need[0], boar: need[1], cattle: need[2] }) === exp, 'canHold distinto de assign');
    if (a) { // la asignación devuelta es válida: un solo tipo por contenedor, sin pasarse de la capacidad y sumando lo pedido
      const cs = E.containers(s, p); const sum = [0, 0, 0]; let valid = a.length === cs.length;
      a.forEach((pl, i) => { if (!pl || !pl.n) return; const t = ['sheep', 'boar', 'cattle'].indexOf(pl.type); sum[t] += pl.n; if (pl.n > cs[i].cap) valid = false; });
      ok('A-assign-valid', valid && sum[0] === need[0] && sum[1] === need[1] && sum[2] === need[2], () => 'asignación inválida ' + J(a) + ' para ' + J(need));
    }
  }
  // capacidad total de los contenedores del motor == modelo
  const cs = E.containers(s, p); const eCaps = cs.filter(c => c.kind === 'pasture').map(c => c.cap).sort((a, b) => a - b), mCaps = model.caps.slice().sort((a, b) => a - b);
  ok('A-containers', J(eCaps) === J(mCaps), () => 'capacidades de pasto motor ' + J(eCaps) + ' vs ' + J(mCaps)); ok('A-singles', cs.filter(c => c.kind !== 'pasture').length === model.singles, () => 'huecos sueltos motor ' + cs.filter(c => c.kind !== 'pasture').length + ' vs ' + model.singles);
}

/* ---------- (B) cosecha: ALIMENTAR (reglamento p.10-11 «Feeding Phase», cocinar y artesanías) — DFS exhaustivo sobre TODAS las secuencias de conversión ----------
   Expectativas escritas aquí: cada adulto 2 comidas (1 jugador: 3), cada recién nacido 1; cereal/hortaliza crudos = 1 comida; Fogón: hortaliza 2, oveja 2, jabalí 2, vaca 3; Hogar: 3/2/3/4;
   Carpintería 1 madera→2, Alfarería 1 arcilla→2, Cestería 1 caña→3 (una vez por cosecha y edificio); animales solo con cocina; mendigo = −1 por comida que falta (y no se pueden recuperar). */
const COOK = { fire1: { veg: 2, sheep: 2, boar: 2, cattle: 3 }, fire2: { veg: 2, sheep: 2, boar: 2, cattle: 3 }, hearth1: { veg: 3, sheep: 2, boar: 3, cattle: 4 }, hearth2: { veg: 3, sheep: 2, boar: 3, cattle: 4 } };
const CRAFT = { joinery: ['wood', 2], joinery2: ['wood', 2], pottery: ['clay', 2], pottery2: ['clay', 2], basket: ['reed', 3], basket2: ['reed', 3] };
const MAJ_ALL = ['fire1', 'fire2', 'hearth1', 'hearth2', 'joinery', 'joinery2', 'pottery', 'pottery2', 'basket', 'basket2', 'clayoven', 'stoneoven', 'well1'].filter(id => E.MAJORS[id]);
const rate = (majors, k) => { let r = k === 'veg' ? 1 : 0; for (const id of majors) if (COOK[id] && COOK[id][k] > r) r = COOK[id][k]; return r; };
const cl = x => { const y = JSON.parse(J(x)); if (C.attach) C.attach(y); return y; };
const GOODS = ['wood', 'clay', 'reed', 'stone', 'grain', 'veg', 'food', 'begging'];
const snap = p => { const o = {}; for (const g of GOODS) o[g] = p[g]; o.animals = Object.assign({}, p.animals); o.used = Object.assign({}, p.usedHarvestCraft || {}); return o; };
function feedScenario() {
  const np = 1 + ri(4), people = 2 + ri(4), newborn = ri(3) === 0 ? Math.min(ri(3), people - 2) : 0;
  const s = newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed: 100 + ri(1000), settings: { notices: false, cards: false } }); E.run(s);
  s.pending = null; s.stack = []; s.phase = 'harvest'; s.round = 4;
  for (const q of s.players) { q.food = 99; q.people = 2; q.newborn = 0; q.grain = 0; q.veg = 0; q.animals = { sheep: 0, boar: 0, cattle: 0 }; q.fields = {}; }
  const p = s.players[0]; p.people = people; p.newborn = newborn; p.food = ri(9); p.grain = ri(4); p.veg = ri(3); p.wood = ri(3); p.clay = ri(3); p.reed = ri(3); p.stone = ri(3);
  p.animals = { sheep: ri(3), boar: ri(3), cattle: ri(3) }; p.begging = ri(3);
  const mj = []; for (const id of MAJ_ALL) if (ri(4) === 0 && !mj.some(x => (E.MAJORS[x].grp) === E.MAJORS[id].grp && E.MAJORS[id].grp !== 'stoneoven')) mj.push(id); p.majors = mj;
  s.start = 0; return s;
}
function feedChecks() {
  const s0 = feedScenario(); const p0 = s0.players[0], np = s0.np;
  const A = np === 1 ? 3 : 2, need = (p0.people - p0.newborn) * A + p0.newborn; const init = snap(p0);
  ctx = '[alimentar np' + np + ' gente ' + p0.people + '/' + p0.newborn + ' bienes ' + J(init) + ' mayores ' + J(p0.majors) + ']';
  const mem = new Set(); let nodes = 0;
  function visit(s, food0) {
    if (nodes++ > 700) return; ST.nodosAlimentar++;
    const pend = s.pending;
    if (!pend || pend.kind !== 'feed' || pend.pid !== 0) return;
    const p = s.players[0], cur = snap(p), key = J(cur); if (mem.has(key)) return; mem.add(key);
    ok('B-need', pend.need === need, () => 'necesidad de comida ' + pend.need + ' vs ' + need);
    // opciones esperadas
    const exp = new Set(); if (cur.grain > 0) exp.add('grain'); if (cur.veg > 0) exp.add('veg'); for (const a of ['sheep', 'boar', 'cattle']) if (cur.animals[a] > 0 && rate(p.majors, a) > 0) exp.add(a);
    for (const id of p.majors) if (CRAFT[id] && !cur.used[id] && cur[CRAFT[id][0]] > 0) exp.add('craft:' + id);
    const got = new Set(pend.options.filter(o => !o.beg).map(o => o.cv === 'craft' ? 'craft:' + o.major : o.cv));
    ok('B-options', J([...exp].sort()) === J([...got].sort()), () => 'conversiones ofrecidas ' + J([...got].sort()) + ' vs ' + J([...exp].sort()) + ' en ' + key);
    ok('B-beg-option', pend.options.some(o => o.beg), 'falta la opción de mendigar');
    pend.options.forEach((o, i) => {
      const s2 = cl(s); E.choose(s2, i); E.run(s2); const p2 = s2.players[0];
      if (o.beg) { ok('B-beg', p2.begging === cur.begging + (need - cur.food) && p2.food === 0, () => 'mendigar: begging ' + p2.begging + ' vs ' + (cur.begging + need - cur.food)); return; }
      let kind = o.cv === 'craft' ? 'craft' : o.cv, gain, spend;
      if (kind === 'grain') { gain = 1; spend = 'grain'; } else if (kind === 'veg') { gain = rate(p.majors, 'veg'); spend = 'veg'; } else if (kind === 'craft') { gain = CRAFT[o.major][1]; spend = CRAFT[o.major][0]; } else { gain = rate(p.majors, kind); spend = null; }
      const paid = cur.food + gain >= need; // al llegar a la comida necesaria se paga solo
      const exFood = paid ? cur.food + gain - need : cur.food + gain;
      const stillAsk = s2.pending && s2.pending.kind === 'feed' && s2.pending.pid === 0;
      if (!paid && stillAsk) ok('B-edge-food', p2.food === exFood && p2.begging === cur.begging, () => 'tras ' + o.id + ' comida ' + p2.food + ' vs ' + exFood);
      else if (paid) ok('B-edge-paid', p2.food === exFood, () => 'tras ' + o.id + ' (se completa el pago) comida ' + p2.food + ' vs ' + exFood);
      if (!paid && !stillAsk) { ok('B-auto-beg', p2.food === 0 && p2.begging === cur.begging + (need - (cur.food + gain)), () => 'mendigo automático tras ' + o.id + ': begging ' + p2.begging + ' vs ' + (cur.begging + need - cur.food - gain)); }
      for (const g of ['wood', 'clay', 'reed', 'stone', 'grain', 'veg']) { const ex = cur[g] - (spend === g ? 1 : 0); ok('B-edge-res', p2[g] === ex, () => 'tras ' + o.id + ' ' + g + ' ' + p2[g] + ' vs ' + ex); }
      if (paid) ok('B-paid-nobeg', p2.begging === cur.begging, 'mendigos al pagar con conversiones');
      if (['sheep', 'boar', 'cattle'].includes(kind)) { const dec = p2.animals[kind] === cur.animals[kind] - 1; ok('B-edge-animal', dec || (s2.pending && s2.pending.kind === 'breed'), () => 'cocinar ' + kind + ': animales ' + J(p2.animals) + ' vs ' + J(cur.animals)); }
      if (o.cv === 'craft') ok('B-craft-once', stillAsk ? !(s2.pending.options.some(q => q.major === o.major)) : true, 'artesanía usada dos veces en la misma cosecha');
      visit(s2, food0);
    });
  }
  const s = cl(s0); E.run(s);
  const p = s.players[0];
  if (s.pending && s.pending.kind === 'feed' && s.pending.pid === 0) { ok('B-ask-reason', init.food < need, () => 'el motor pregunta aunque ya hay comida suficiente (' + init.food + '/' + need + ')'); visit(s, init.food); }
  else if (init.food >= need) ok('B-autopay', p.food === init.food - need && p.begging === init.begging, () => 'pago automático: comida ' + p.food + ' vs ' + (init.food - need) + ' begging ' + p.begging + ' vs ' + init.begging);
  else { // sin ninguna conversión posible: mendigo automático
    const anyConv = init.grain > 0 || init.veg > 0 || ['sheep', 'boar', 'cattle'].some(a => init.animals[a] > 0 && rate(p.majors, a) > 0) || p.majors.some(id => CRAFT[id] && init[CRAFT[id][0]] > 0);
    ok('B-noconv', !anyConv, () => 'el motor mendiga sin preguntar habiendo conversiones posibles');
    ok('B-auto-beg0', p.begging === init.begging + (need - init.food) && p.food === 0, () => 'mendigo automático: begging ' + p.begging + ' vs ' + (init.begging + need - init.food));
  }
}
/* ---------- (C) cría (reglamento p.10 «Breeding Phase»): cada tipo con ≥2 animales recibe exactamente 1 cría, solo si cabe; los padres no tienen que vivir juntos ---------- */
function breedChecks(farm) {
  const model = capModel(farm); if (model.caps.length > 6) return;
  const have = [ri(7), ri(7), ri(7)]; for (let k = 0; k < 3; k++) if (ri(3) === 0) have[k] = ri(2);
  if (!feasible(model, have)) return;
  const names = ['sheep', 'boar', 'cattle']; const cand = [0, 1, 2].filter(t => have[t] >= 2);
  const feas = []; for (let m = 1; m < 8; m++) { const sub = cand.filter(t => m >> t & 1); if (sub.length !== [0, 1, 2].filter(t => m >> t & 1).length) continue; const n = have.slice(); sub.forEach(t => n[t]++); if (feasible(model, n)) feas.push(sub); }
  const maximal = feas.filter(a => !feas.some(b => b.length > a.length && a.every(x => b.includes(x))));
  const s = newState(farm, 0); const p = s.players[0]; p.animals = { sheep: have[0], boar: have[1], cattle: have[2] };
  ctx = '[cría ' + J(have) + ' pastos ' + J(model.caps) + ' sueltos ' + model.singles + ']';
  A_push(s, { t: 'breed', pid: 0 });
  const fin = st => [st.animals.sheep, st.animals.boar, st.animals.cattle];
  if (!maximal.length) { ok('C-none', !(s.pending && s.pending.kind === 'breed') && J(fin(p)) === J(have), () => 'sin hueco: animales ' + J(fin(p)) + ' (pedía cría)'); return; }
  if (maximal.length === 1) { ST.criaAuto++; const ex = have.slice(); maximal[0].forEach(t => ex[t]++); ok('C-auto', !(s.pending && s.pending.kind === 'breed') && J(fin(p)) === J(ex), () => 'cría automática ' + J(fin(p)) + ' vs ' + J(ex)); return; }
  ST.criaPregunta++; ok('C-ask', s.pending && s.pending.kind === 'breed', 'debe preguntar qué animales crían si no caben todos');
  if (!(s.pending && s.pending.kind === 'breed')) return;
  const gotSets = s.pending.options.map(o => o.sel.map(a => names.indexOf(a)).sort().join('+')).sort(), expSets = maximal.map(a => a.slice().sort().join('+')).sort();
  ok('C-options', J(gotSets) === J(expSets), () => 'opciones de cría ' + J(gotSets) + ' vs ' + J(expSets));
  s.pending.options.forEach((o, i) => { const s2 = cl(s); E.choose(s2, i); E.run(s2); const ex = have.slice(); o.sel.forEach(a => ex[names.indexOf(a)]++); ok('C-apply', J(fin(s2.players[0])) === J(ex), () => 'cría elegida ' + o.id + ': ' + J(fin(s2.players[0])) + ' vs ' + J(ex)); });
}

/* ---------- (D) PUNTUACIÓN final exacta (008 p.11-12 «Scoring»), sin cartas, sobre estados aleatorios con mayores (incl. las copias de 5-6 jugadores) ---------- */
const MPTS = { fire1: 1, fire2: 1, fire3: 1, hearth1: 1, hearth2: 1, hearth3: 1, clayoven: 2, clayoven2: 2, stoneoven: 3, stoneoven2: 3, joinery: 2, joinery2: 2, pottery: 2, pottery2: 2, basket: 2, basket2: 2, well1: 4, well2: 4 };
const BON = { joinery: ['wood', [3, 5, 7]], joinery2: ['wood', [3, 5, 7]], pottery: ['clay', [3, 5, 7]], pottery2: ['clay', [3, 5, 7]], basket: ['reed', [2, 4, 5]], basket2: ['reed', [2, 4, 5]] };
const tier = (u, t) => u >= t[2] ? 3 : u >= t[1] ? 2 : u >= t[0] ? 1 : 0;
function bonusIndep(majors, p) { let tot = 0; for (const res of ['wood', 'clay', 'reed']) { const copies = majors.filter(id => BON[id] && BON[id][0] === res); if (!copies.length) continue; const th = BON[copies[0]][1], have = p[res]; if (copies.length === 1) tot += tier(have, th); else { let b = 0; for (let u = 0; u <= have; u++) b = Math.max(b, tier(u, th) + tier(have - u, th)); tot += b; } } return tot; }
function scoreChecks(farm) {
  const s = newState(farm, 0); const p = s.players[0]; const R = s.players[0];
  const nf = farm.cells.filter(v => v === 2).length;
  p.fields = {}; farm.cells.forEach((v, i) => { if (v === 2 && ri(3)) p.fields[i] = ri(2) ? { crop: 'grain', n: 1 + ri(3) } : { crop: 'veg', n: 1 + ri(2) }; });
  p.grain = ri(9); p.veg = ri(5); p.animals = { sheep: ri(10), boar: ri(9), cattle: ri(8) }; p.people = 2 + ri(4); p.begging = ri(4); p.house = ['wood', 'clay', 'stone'][ri(3)]; p.cardFields = [];
  p.wood = ri(9); p.clay = ri(9); p.reed = ri(7); p.stone = ri(4); p.food = ri(20);
  const mj = []; for (const id of Object.keys(MPTS)) if (E.MAJORS[id] && ri(3) === 0) mj.push(id); p.majors = mj; p.minors = []; p.occs = []; p.bonus = 0;
  const row = E.scorePlayer(s, p);
  const past = pastureMasks(farm.cells, farm.fence); let union = 0; past.forEach(m => union |= m);
  const T = (x, a) => { let r = a[0][1]; for (const [th, v] of a) if (x >= th) r = v; return r; };
  let grain = p.grain, veg = p.veg; for (const k in p.fields) { if (p.fields[k].crop === 'grain') grain += p.fields[k].n; else veg += p.fields[k].n; }
  const rooms = farm.cells.filter(v => v === 1).length; let unused = 0, fst = 0; for (let i = 0; i < NC; i++) { if (farm.cells[i] === 0 && !farm.stable[i] && !(union >> i & 1)) unused++; if (farm.stable[i] && (union >> i & 1)) fst++; }
  const exp = {
    fields: T(nf, [[0, -1], [2, 1], [3, 2], [4, 3], [5, 4]]), pastures: past.length === 0 ? -1 : Math.min(4, past.length), grain: T(grain, [[0, -1], [1, 1], [4, 2], [6, 3], [8, 4]]), veg: veg === 0 ? -1 : Math.min(4, veg),
    sheep: T(p.animals.sheep, [[0, -1], [1, 1], [4, 2], [6, 3], [8, 4]]), boar: T(p.animals.boar, [[0, -1], [1, 1], [3, 2], [5, 3], [7, 4]]), cattle: T(p.animals.cattle, [[0, -1], [1, 1], [2, 2], [4, 3], [6, 4]]),
    unused: -unused, fencedStables: Math.min(4, fst), rooms: ({ wood: 0, clay: 1, stone: 2 })[p.house] * rooms, people: 3 * p.people, begging: -3 * p.begging,
    cards: mj.reduce((a, id) => a + MPTS[id], 0), bonus: bonusIndep(mj, p)
  };
  ctx = '[puntuación celdas ' + farm.cells.join('') + ' mayores ' + J(mj) + ']';
  let sum = 0; for (const k in exp) { ok('D-' + k, row[k] === exp[k], () => k + ' motor ' + row[k] + ' vs ' + exp[k] + ' (grano ' + grain + ' hort ' + veg + ' animales ' + J(p.animals) + ' recursos ' + p.wood + '/' + p.clay + '/' + p.reed + ')'); sum += exp[k]; }
  ok('D-total', row.total === sum, () => 'total motor ' + row.total + ' vs ' + sum); ok('D-tiebreak', row.tiebreak === p.wood + p.clay + p.reed + p.stone, 'desempate');
}

/* ---------- (F) DISPONIBILIDAD de cada casilla de acción (2 jugadores, sin cartas) sobre estados aleatorios: oferta del motor == lo que permite el reglamento ---------- */
const MCOST = { fire1: { clay: 2 }, fire2: { clay: 3 }, hearth1: { clay: 4 }, hearth2: { clay: 5 }, clayoven: { clay: 3, stone: 1 }, stoneoven: { clay: 1, stone: 3 }, joinery: { wood: 2, stone: 2 }, pottery: { clay: 2, stone: 2 }, basket: { reed: 2, stone: 2 }, well1: { wood: 1, stone: 3 } };
const MGRP = { fire1: 'fire', fire2: 'fire', hearth1: 'hearth', hearth2: 'hearth', clayoven: 'o', stoneoven: 'o', joinery: 'j', pottery: 'p', basket: 'b', well1: 'w' };
const affordO = (p, c) => Object.keys(c).every(k => p[k] >= c[k]);
function availChecks(farm) {
  const r = 1 + ri(14), s = newGame({ players: [{ name: 'A' }, { name: 'B' }], seed: 50 + ri(900), settings: { notices: false, cards: false } }); E.run(s);
  s.settings.cards = false; s.pending = null; s.stack = []; const p = s.players[0]; const q1 = s.players[1];
  p.cells = farm.cells.slice(); p.stable = farm.stable.slice(); p.fence = new Array(60).fill(0); farm.fence.forEach(k => p.fence[ENG[k]] = 1); p.fencesLeft = 15 - farm.fence.size; p.stablesLeft = 4 - farm.stable.filter(Boolean).length;
  p.fields = {}; p.house = ['wood', 'clay', 'stone'][ri(3)]; p.people = 2 + ri(4); p.placed = 0; p.homePeople = p.people; p.newborn = 0; p.occCount = ri(4); p.occs = new Array(p.occCount).fill('X');
  for (const g of ['wood', 'clay', 'reed', 'stone', 'grain', 'veg', 'food']) p[g] = ri(3) === 0 ? 0 : ri(7);
  p.animals = { sheep: ri(3), boar: ri(2), cattle: ri(2) };
  farm.cells.forEach((v, i) => { if (v === 2 && ri(2)) p.fields[i] = { crop: 'grain', n: 2 }; });
  const owned = []; for (const id of Object.keys(MCOST)) { const sup = s.supplyMajors[id]; if (sup === undefined) continue; if (ri(5) === 0) { s.supplyMajors[id] = false; if (ri(2)) owned.push(id); } }
  p.majors = owned.filter(id => ri(1) + 1); owned.forEach(id => { if (!p.majors.includes(id)) p.majors.push(id); });
  p.hand.occ = ri(2) ? ['X1'] : [];
  s.round = r - 1; // 'prep' pasa a la ronda r
  for (const id in s.spaces) { const q = s.spaces[id]; q.occ = []; if (q.round) q.revealed = q.round <= r; }
  const occupied = new Set(); for (const id in s.spaces) { const q = s.spaces[id]; if ((q.round && !q.revealed)) continue; if (ri(4) === 0) { q.occ = [ri(2)]; occupied.add(id); } }
  s.phase = 'work'; s.turn = 0; s.round = r; for (const q of s.players) { q.placed = 0; q.homePeople = q.people; } q1.homePeople = 0; E.run(s);
  const pend = s.pending; if (!pend || pend.kind !== 'place') return;
  ST.casillasProbadas += pend.options.filter(o => o.space).length; const got = new Set(pend.options.filter(o => o.space).map(o => o.space));
  ctx = '[disponibilidad ronda ' + r + ' casa ' + p.house + ' bienes ' + J(['wood', 'clay', 'reed', 'stone', 'grain', 'veg', 'food'].map(g => p[g])) + ' personas ' + p.people + ' mayores ' + J(p.majors) + ' celdas ' + p.cells.join('') + ']';
  // --- esperado ---
  const exp = new Set(); const sp = id => s.spaces[id]; const revealed = id => !sp(id).round || sp(id).revealed; const free = id => revealed(id) && !occupied.has(id);
  const rooms = p.cells.filter(v => v === 1).length;
  const past = pastureMasks(farm.cells, farm.fence); let union = 0; past.forEach(m => union |= m);
  const plowC = []; const hasField = farm.cells.some(v => v === 2); for (let i = 0; i < NC; i++) { if (farm.cells[i] !== 0 || farm.stable[i] || (union >> i & 1)) continue; if (hasField && !nb4(i).some(n => farm.cells[n] === 2)) continue; plowC.push(i); }
  const roomC = []; for (let i = 0; i < NC; i++) { if (farm.cells[i] !== 0 || farm.stable[i] || (union >> i & 1)) continue; if (nb4(i).some(n => farm.cells[n] === 1)) roomC.push(i); }
  const stC = []; for (let i = 0; i < NC; i++) if (farm.cells[i] === 0 && !farm.stable[i]) stC.push(i);
  const roomCost = { [p.house]: 5, reed: 2 };
  const canRoom = affordO(p, roomCost) && roomC.length > 0, canStable = p.wood >= 2 && p.stablesLeft > 0 && stC.length > 0;
  const emptyF = farm.cells.some((v, i) => v === 2 && !p.fields[i]);
  const cookV = p.majors.some(id => MGRP[id] === 'hearth') ? 3 : p.majors.some(id => MGRP[id] === 'fire') ? 2 : 1;
  const cookA = a => { let b = 0; for (const id of p.majors) { const g = MGRP[id]; const t = g === 'hearth' ? { sheep: 2, boar: 3, cattle: 4 } : g === 'fire' ? { sheep: 2, boar: 2, cattle: 3 } : null; if (t && t[a] > b) b = t[a]; } return b; };
  const reach = p.food + p.grain + p.veg * cookV + ['sheep', 'boar', 'cattle'].reduce((a, k) => a + p.animals[k] * cookA(k), 0);
  const bakeImp = p.majors.some(id => ['fire', 'hearth', 'o'].includes(MGRP[id]));
  const topAvail = id => s.supplyMajors[id];
  const canMajor = Object.keys(MCOST).some(id => topAvail(id) && affordO(p, MCOST[id])) || (p.majors.some(id => MGRP[id] === 'fire') && ['hearth1', 'hearth2'].some(id => topAvail(id)));
  const renoNext = p.house === 'wood' ? 'clay' : p.house === 'clay' ? 'stone' : null; const canReno = !!renoNext && p.reed >= 1 && p[renoNext] >= rooms;
  const fencePlansN = (() => { const lim = Math.min(p.wood, p.fencesLeft); return lim >= 1 && legalSteps(farm.cells, farm.fence, lim).size > 0; })();
  const rule = {
    farmExpansion: canRoom || canStable, meetingPlace: true, grainSeeds: true, farmland: plowC.length > 0, lessons1: p.hand.occ.length > 0 && reach >= (p.occCount === 0 ? 0 : 1), dayLaborer: true,
    forest: true, clayPit: true, reedBank: true, fishing: true, fencing: fencePlansN, majorImp: canMajor, grainUtil: (p.grain > 0 && emptyF) || (p.veg > 0 && emptyF) || (p.grain > 0 && bakeImp),
    sheepMarket: true, westQuarry: true, houseRedev: canReno, basicWish: p.people < 5 && rooms > p.people, pigMarket: true, vegSeeds: true, eastQuarry: true, cattleMarket: true,
    cultivation: plowC.length > 0 || (emptyF && (p.grain > 0 || p.veg > 0)), urgentWish: p.people < 5, farmRedev: canReno
  };
  for (const id in rule) if (s.spaces[id] && free(id) && rule[id]) exp.add(id);
  ok('F-space-set', J([...exp].sort()) === J([...got].sort()), () => 'casillas ofrecidas ' + J([...got].sort()) + ' vs ' + J([...exp].sort()) + ' diferencia: motor-sobra ' + J([...got].filter(x => !exp.has(x))) + ' falta ' + J([...exp].filter(x => !got.has(x))));
}

let nFarm = 0;
function oneFarm() {
  const farm = genFarm(); nFarm++;
  ctx = '[granja ' + nFarm + ' celdas ' + farm.cells.join('') + ' est ' + farm.stable.join('') + ' vallas ' + [...farm.fence].sort().join(' ') + ']';
  const wood = ri(3) === 0 ? 15 : ri(16), mode = ri(5); // 0: una sola (f.one), 1: gratis, resto: normal; y vallas gratis 'fl'
  const fl = mode === 2 ? 1 + ri(3) : 0, one = mode === 0, free = mode === 1;
  const left = 15 - farm.fence.size;
  const s = newState(farm, wood); const p = s.players[0];
  // consistencia del propio generador: mis pastos == pastos del motor
  ok('F-pastures-init', pastureCellKeys(pastureMasks(farm.cells, farm.fence)) === E.pastures(p).map(q => q.cells.join(',')).sort().join('|'), () => 'pastos iniciales motor ' + E.pastures(p).map(q => q.cells.join(',')) + ' vs ' + pastureMasks(farm.cells, farm.fence).map(m => bits(m).join(',')));
  // oferta de vallas
  const fr = { t: 'fence', pid: 0, built: 0, optional: true }; if (one) fr.one = true; if (free) fr.free = true; if (fl) fr.fl = fl;
  const limit = one ? Math.min(4, left, wood + 0) : free ? left : Math.min(left, wood + fl);
  // 'one' exige un solo espacio; coste máx. 4 (B002/C170/B170); la madera cuenta (+ fl)
  const limitOne = one ? Math.min(4, left, wood) : limit;
  const exp = legalSteps(farm.cells, farm.fence, one ? limitOne : limit);
  if (one) for (const [k, v] of [...exp]) if (k.split(',').length !== 1) exp.delete(k);
  A_push(s, fr);
  const pend = s.pending;
  if (!exp.size) { ok('F-none', !pend || pend.kind !== 'fence', () => 'el motor ofrece vallas pero no hay ninguna legal: ' + (pend && pend.options.map(o => o.id))); finish(farm, wood); capacityChecks(farm); breedChecks(farm); scoreChecks(farm); availChecks(farm); if (nFarm % 2 === 0) feedChecks(); return; }
  ok('F-offered', pend && pend.kind === 'fence', () => 'el motor no ofrece vallas habiendo ' + exp.size + ' legales'); if (!pend || pend.kind !== 'fence') return;
  const got = new Map(); for (const o of pend.options) if (o.plan) got.set(o.plan.cells.join(','), { cost: o.plan.cost, edges: o.plan.edges });
  for (const [k, v] of exp) { const g = got.get(k); ok('F-missing', !!g, () => 'legal no ofrecido: celdas ' + k + ' coste ' + v.cost + ' (madera ' + wood + ', quedan ' + left + ', modo ' + (one ? 'una' : free ? 'gratis' : fl ? 'fl' + fl : 'normal') + ')'); if (g) ok('F-cost', g.cost === v.cost, () => 'celdas ' + k + ' coste motor ' + g.cost + ' vs ' + v.cost); }
  for (const [k, g] of got) ok('F-extra', exp.has(k), () => 'ofrecido ilegal: celdas ' + k + ' coste ' + g.cost + ' (madera ' + wood + ', quedan ' + left + ', modo ' + (one ? 'una' : free ? 'gratis' : fl ? 'fl' + fl : 'normal') + ')');
  const hasDone = pend.options.some(o => o.id === 'done'); ok('F-done', hasDone, 'falta «terminar/no construir» con acción opcional');
  // aplicar una muestra de planes y comparar el efecto
  ST.planesLegales += exp.size; if (pastureMasks(farm.cells, farm.fence).length) ST.farmsConPasto++; for (const v of exp.values()) { if (pastureMasks(farm.cells, farm.fence).some(q => (v.mask & q) === v.mask)) ST.subdivisiones++; }
  const keys = [...exp.keys()]; const sample = []; for (let k = 0; k < Math.min(3, keys.length); k++) sample.push(keys[ri(keys.length)]);
  for (const k of new Set(sample)) {
    ST.planesAplicados++; const v = exp.get(k); const s2 = newState(farm, wood); const p2 = s2.players[0]; A_push(s2, JSON.parse(J(fr)));
    const idx = s2.pending.options.findIndex(o => o.plan && o.plan.cells.join(',') === k); if (idx < 0) continue; E.choose(s2, idx); E.run(s2);
    const after = new Set(farm.fence); v.edges.forEach(e => after.add(e));
    const eg = engFenceFence(p2); ok('F-apply-edges', eg.size === after.size && [...after].every(e => eg.has(e)), () => 'aristas tras aplicar ' + k + ': motor ' + [...eg].sort() + ' vs ' + [...after].sort());
    const paid = free ? 0 : Math.max(0, v.cost - fl); ok('F-apply-wood', p2.wood === wood - paid, () => 'madera tras ' + k + ' (coste ' + v.cost + ', fl ' + fl + ') motor ' + p2.wood + ' vs ' + (wood - paid));
    ok('F-apply-left', p2.fencesLeft === left - v.cost, () => 'vallas restantes ' + p2.fencesLeft + ' vs ' + (left - v.cost));
    ok('F-apply-pastures', pastureCellKeys(pastureMasks(farm.cells, after)) === E.pastures(p2).map(q => q.cells.join(',')).sort().join('|'), () => 'pastos tras ' + k + ' motor ' + E.pastures(p2).map(q => q.cells.join(',')) + ' vs ' + pastureMasks(farm.cells, after).map(m => bits(m).join(',')));
    // un pasto nuevo creado con k contiene exactamente esas celdas
    ok('F-apply-new', pastureMasks(farm.cells, after).some(m => bits(m).join(',') === k), () => 'el pasto ' + k + ' no existe tras aplicar');
    // el motor no puede dejar la acción con más de 15 vallas ni vallas fuera de las aristas del tablero
    ok('F-max15', after.size <= 15, 'más de 15 vallas'); ok('F-fenced-cell-rooms', farm.cells.every((v2, i) => v2 === 0 || !pastureMasks(farm.cells, after).some(m => m >> i & 1)), 'pasto sobre ficha');
  }
  finish(farm, wood); capacityChecks(farm); breedChecks(farm); scoreChecks(farm); availChecks(farm); if (nFarm % 2 === 0) feedChecks();
}
function A_push(s, f) { s.pending = null; E.push(s, f); E.run(s); }
function finish(farm, wood) {
  // ----- arar -----
  const s = newState(farm, wood); const p = s.players[0];
  const past = pastureMasks(farm.cells, farm.fence); const union = past.reduce((a, b) => a | b, 0); const hasField = farm.cells.some(v => v === 2);
  const expPlow = []; for (let i = 0; i < NC; i++) { if (farm.cells[i] !== 0 || farm.stable[i] || (union >> i & 1)) continue; if (hasField && !nb4(i).some(n => farm.cells[n] === 2)) continue; expPlow.push(i); }
  A_push(s, { t: 'plow', pid: 0 });
  const gotPlow = s.pending && s.pending.kind === 'plow' ? s.pending.options.filter(o => o.cell !== undefined).map(o => o.cell).sort((a, b) => a - b) : [];
  ok('P-cells', J(gotPlow) === J(expPlow), () => 'arar: motor ' + J(gotPlow) + ' vs ' + J(expPlow));
  if (gotPlow.length) { const i = s.pending.options.findIndex(o => o.cell === gotPlow[0]); E.choose(s, i); E.run(s); ok('P-apply', p.cells[gotPlow[0]] === 2 && p.cells.filter(v => v === 2).length === farm.cells.filter(v => v === 2).length + 1, 'efecto de arar'); }
  // ----- habitaciones y establos -----
  const s3 = newState(farm, 99, (ss, pp) => { pp.clay = 99; pp.reed = 99; pp.stone = 99; });
  const woodHouse = s3.players[0].house === 'wood'; ok('R-house', woodHouse, 'la casa inicial debe ser de madera');
  A_push(s3, { t: 'build', pid: 0, rooms: true, stables: true, built: 0 });
  const optsR = s3.pending && s3.pending.kind === 'build' ? s3.pending.options : [];
  const gotRooms = [...new Set(optsR.filter(o => o.kind === 'room').map(o => o.cell))].sort((a, b) => a - b), gotSt = optsR.filter(o => o.kind === 'stable').map(o => o.cell).sort((a, b) => a - b);
  const expRooms = []; for (let i = 0; i < NC; i++) { if (farm.cells[i] !== 0 || farm.stable[i] || (union >> i & 1)) continue; if (nb4(i).some(n => farm.cells[n] === 1)) expRooms.push(i); }
  const expSt = []; if (farm.stable.filter(Boolean).length < 4) for (let i = 0; i < NC; i++) if (farm.cells[i] === 0 && !farm.stable[i]) expSt.push(i);
  ok('R-cells', J(gotRooms) === J(expRooms), () => 'habitaciones: motor ' + J(gotRooms) + ' vs ' + J(expRooms)); ok('S-cells', J(gotSt) === J(expSt), () => 'establos: motor ' + J(gotSt) + ' vs ' + J(expSt));
  // coste de la habitación (madera: 5 madera + 2 caña) y del establo (2 madera)
  const ro = optsR.find(o => o.kind === 'room'); if (ro) { const c = ro.cost || {}; ok('R-cost', c.wood === 5 && c.reed === 2 && Object.keys(c).filter(k => c[k]).length === 2, () => 'coste habitación madera ' + J(c)); }
  if (gotSt.length) { const s4 = newState(farm, 2); A_push(s4, { t: 'build', pid: 0, rooms: false, stables: true, built: 0 }); const i = s4.pending.options.findIndex(o => o.kind === 'stable'); E.choose(s4, i); E.run(s4); ok('S-cost', s4.players[0].wood === 0, () => 'coste del establo: madera ' + s4.players[0].wood); ok('S-set', s4.players[0].stable.filter(Boolean).length === farm.stable.filter(Boolean).length + 1, 'establo no colocado'); }
  if (farm.stable.filter(Boolean).length < 4 && gotSt.length) { const s5 = newState(farm, 1); A_push(s5, { t: 'build', pid: 0, rooms: false, stables: true, built: 0 }); ok('S-need2', !(s5.pending && s5.pending.kind === 'build' && s5.pending.options.some(o => o.kind === 'stable')), 'establo con 1 madera'); }
}
buildEdgeMap();
for (let g = 0; g < N; g++) oneFarm();
const ids = Object.keys(V); console.log(J({ granjas: N, checks, cobertura: ST }));
if (!ids.length) console.log('SIN VIOLACIONES'); else for (const id of ids) console.log('  ' + id + ' x' + V[id] + ' :: ' + S[id].slice(0, 420));
process.exitCode = ids.length ? 1 : 0;
