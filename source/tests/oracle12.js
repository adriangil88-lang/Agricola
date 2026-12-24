'use strict';
/* ORÁCULO 12 — METAMÓRFICO + PUNTUACIÓN EXACTA + HORNEO/ALIMENTACIÓN por fuerza bruta. Independiente de los oráculos 1-11 y del motor.
   (S) Serialización: cada partida se juega dos veces con la misma política (hash de las opciones, sin azar): una normal y otra donde el estado se
       serializa a JSON y se re-lee ANTES DE CADA DECISIÓN. El estado final debe ser idéntico (garantiza que guardar/cargar y el modo online no pierden nada) — 1 a 6 jugadores, con y sin cartas.
   (R) Simetría de asiento: la misma partida con los jugadores rotados k asientos (y el jugador inicial rotado) debe dar a cada JUGADOR NOMBRADO la misma puntuación total y las mismas categorías.
   (P) Puntuación exacta: un puntuador nuevo, escrito desde las tablas del apéndice p.11-12 (008), se compara con scorePlayer y con el ganador/desempate de score() en TODAS las partidas completas (sin cartas).
   (H) Horneo: para conjuntos aleatorios de mayores (incluidas copias dobles 5-6) y n de cereal, bakeFood(p,n) = máximo por programación dinámica propia; y las opciones k ofrecidas por la acción de hornear son exactamente 1..máx.
   (F) Alimentación: DFS sobre TODAS las secuencias de conversión del motor desde estados aleatorios; el conjunto de estados finales debe ser exactamente el que sale de la regla «se convierte hasta tener comida suficiente, o se mendiga».
   Uso: node tests/oracle12.js [partidas] [semilla]    MUT=<id> para mutaciones */
const fs = require('fs'), path = require('path');
const MUT = process.env.MUT || '';
let E;
if (MUT) {
  let src = fs.readFileSync(path.resolve(__dirname, '../src/engine.js'), 'utf8'); const rep = (a, b) => { if (!src.includes(a)) throw new Error('mut: ' + a); src = src.replace(a, b); };
  if (MUT === 'bake') rep("slots.push(m.grp === 'stoneoven' && stoneOvens >= 2 ? 5 : m.bake.rate)", "slots.push(m.bake.rate)");
  if (MUT === 'score') rep("R.people = 3 * p.people;", "R.people = 2 * p.people;");
  if (MUT === 'tie') rep("rows[b].total - rows[a].total || rows[b].tiebreak - rows[a].tiebreak", "rows[b].total - rows[a].total");
  if (MUT === 'feed') rep("const adult = s.np === 1 ? 3 : 2, need = (p.people - p.newborn) * adult + p.newborn * 1;", "const adult = s.np === 1 ? 3 : 2, need = (p.people - p.newborn) * adult + p.newborn * 2;");
  if (MUT === 'seat') rep("const p = s.players[(s.start + f.pi) % s.np];", "const p = s.players[f.pi % s.np];");
  if (MUT === 'cook') rep("if (m.cook) for (const k in m.cook) r[k] = Math.max(r[k], m.cook[k]);", "if (m.cook) for (const k in m.cook) r[k] = m.cook[k];");
  if (MUT === 'serial') rep("log(s, p.name + ' feeds the family (' + f.need + ' food)', p.id);", "log(s, p.name + ' feeds the family (' + f.need + ' food)', p.id); if (!s._k) s._k = 0; s._k++; if (typeof Map !== 'undefined') s._m = new Map([[1, s._k]]);");
  const tmp = path.resolve(__dirname, '../src/_engine_mut12.js'); fs.writeFileSync(tmp, src); E = require(tmp); { const real = require.resolve('../src/engine.js'); require.cache[real] = require.cache[tmp]; }
  process.on('exit', () => { try { fs.unlinkSync(tmp); } catch (e) { } });
} else E = require('../src/engine.js');
const C = require('../src/cards.js'); require('../src/cards_minor_fx.js'); require('../src/cards_occ_fx.js');
const N = +process.argv[2] || 40; let seed = +process.argv[3] || 12100;
const J = JSON.stringify; const V = {}, S = {}; let checks = 0, ctx = '';
const ST = { partidas: 0, decisiones: 0, mendigos: 0, mayores: 0, hornos: 0, alim: 0, estadosFinales: 0 };
const ok = (id, c, msg) => { checks++; if (!c) { V[id] = (V[id] || 0) + 1; if (!S[id]) S[id] = ctx + ' ' + (typeof msg === 'function' ? msg() : msg); } };
let x0 = seed >>> 0; const rnd = () => { x0 |= 0; x0 = x0 + 0x6D2B79F5 | 0; let z = Math.imul(x0 ^ x0 >>> 15, 1 | x0); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
const ri = n => Math.floor(rnd() * n);
const hash = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

/* ---------- partidas con política determinista (no depende del asiento ni de nombres) ---------- */
function mkGame(np, gseed, cards, rot, startIdx) {
  const names = Array.from({ length: np }, (_, i) => 'P' + i); const order = names.map((_, i) => names[(i + rot) % np]);
  const s = C.newGame({ players: order.map(n => ({ name: n })), seed: gseed, startPlayer: (startIdx - rot + np) % np, randomStart: false, settings: { notices: false } });
  if (!cards) s.settings.cards = false; return s;
}
function play(s, salt, roundtrip) {
  let steps = 0; const seen = new Map(); let feedSeen = -1, feedRound = -1, feedFirst = -1; E.run(s);
  while (!s.over && steps++ < 9000) {
    if (!s.pending) { E.run(s); if (!s.pending) break; }
    if (roundtrip) { const t = JSON.parse(J(s)); C.attach(t); s = t; }
    if (s.pending.kind === 'feed') { const q = s.players[s.pending.pid]; const exp = (q.people - q.newborn) * (s.np === 1 ? 3 : 2) + q.newborn; ok('H-need', s.pending.need === exp, () => 'comida necesaria ' + s.pending.need + ' vs ' + exp + ' (' + q.people + ' personas, ' + q.newborn + ' recién nacidos)'); ST.alimJ = (ST.alimJ || 0) + 1;
      if (s.round !== feedRound) { feedRound = s.round; feedSeen = -1; } const rk = (s.pending.pid - s.start + s.np) % s.np; ok('H-feed-order', rk >= feedSeen, () => 'se alimenta fuera de orden desde el jugador inicial: rango ' + rk + ' tras ' + feedSeen); feedSeen = Math.max(feedSeen, rk); }
    const o = s.pending.options; const sig = salt + '|' + s.round + '|' + s.pending.kind + '|' + o.map(x => x.id).join(',');
    // sesgo: evitar mendigar y 'skip' siempre, para recorrer partidas ricas
    const rep = (seen.get(sig) || 0) + 1; seen.set(sig, rep); let idx = hash(sig + '#' + rep) % o.length; if (o[idx].beg && o.length > 1) idx = (idx + 1) % o.length;
    E.choose(s, idx); ST.decisiones++;
  }
  return s;
}
const finalSig = s => J({ pl: s.players.map(p => [p.name, p.food, p.wood, p.clay, p.reed, p.stone, p.grain, p.veg, p.animals, p.house, p.people, p.begging, p.majors.slice().sort(), p.cells, p.fence, p.stable, p.fields]), r: s.round, over: s.over, res: s.result && s.result.rows.map(r => r.total) });

/* ---------- puntuador independiente (008 p.11-12) ---------- */
const bandsLow = (v, th) => { // th = umbrales [a,b,c,d] para 1,2,3,4 pts; <th[0] → -1 si 0
  if (v === 0) return -1; let pts = 1; for (let i = 1; i < th.length; i++) if (v >= th[i]) pts = i + 1; return pts; };
function indepScore(s, p) {
  // campos: fichas de campo
  let nf = 0, grain = p.grain, veg = p.veg; for (let i = 0; i < 15; i++) if (p.cells[i] === 2) nf++;
  for (const k in p.fields) { const f = p.fields[k]; if (f.crop === 'grain') grain += f.n; else if (f.crop === 'veg') veg += f.n; }
  const fields = nf >= 5 ? 4 : nf === 4 ? 3 : nf === 3 ? 2 : nf === 2 ? 1 : -1;
  // pastos: componentes de casillas vacías (sin sala/campo) cercadas totalmente
  const free = i => p.cells[i] === 0; const R = 3, Cc = 5; const edge = (a, b) => { // arista entre casillas adyacentes a,b
    const [ra, ca] = [Math.floor(a / 5), a % 5], [rb, cb] = [Math.floor(b / 5), b % 5];
    if (ra === rb) { const c = Math.max(ca, cb); return 'v' + ra + ',' + c; } const r = Math.max(ra, rb); return 'h' + r + ',' + ca; };
  void edge;
  return null;
}
// Para no depender de la numeración de aristas del motor, el puntuador independiente toma los PASTOS de E.pastures(p) (su geometría ya está verificada por el oráculo 9)
// y recalcula todo lo demás desde cero.
function score2(s, p) {
  const ps = E.pastures(p);
  let nf = 0, grain = p.grain, veg = p.veg; for (let i = 0; i < 15; i++) if (p.cells[i] === 2) nf++;
  for (const k in p.fields) { const f = p.fields[k]; if (f.crop === 'grain') grain += f.n; else if (f.crop === 'veg') veg += f.n; }
  const T = (v, a) => v <= 0 ? -1 : (a.filter(x => v >= x).length);
  const row = {};
  row.fields = nf <= 1 ? -1 : nf >= 5 ? 4 : nf - 1;
  row.pastures = ps.length === 0 ? -1 : Math.min(ps.length, 4);
  row.grain = grain === 0 ? -1 : T(grain, [1, 4, 6, 8]);
  row.veg = veg === 0 ? -1 : Math.min(veg, 4);
  row.sheep = p.animals.sheep === 0 ? -1 : T(p.animals.sheep, [1, 4, 6, 8]);
  row.boar = p.animals.boar === 0 ? -1 : T(p.animals.boar, [1, 3, 5, 7]);
  row.cattle = p.animals.cattle === 0 ? -1 : T(p.animals.cattle, [1, 2, 4, 6]);
  // casillas sin usar: ni sala, ni campo, ni pasto (cercada), ni establo
  const inPast = new Set(); ps.forEach(q => q.cells.forEach(c => inPast.add(c)));
  let unused = 0, fst = 0; for (let i = 0; i < 15; i++) { const used = p.cells[i] !== 0 || p.stable[i] || inPast.has(i); if (!used) unused++; if (p.stable[i] && inPast.has(i)) fst++; }
  row.unused = -unused; row.fencedStables = Math.min(fst, 4);
  const rooms = p.cells.filter(c => c === 1).length; row.rooms = p.house === 'clay' ? rooms : p.house === 'stone' ? 2 * rooms : 0;
  row.people = 3 * p.people;
  const PTS = { fire1: 1, fire2: 1, fire3: 1, hearth1: 1, hearth2: 1, hearth3: 1, clayoven: 2, clayoven2: 2, stoneoven: 3, stoneoven2: 3, joinery: 2, joinery2: 2, pottery: 2, pottery2: 2, basket: 2, basket2: 2, well1: 4, well2: 4 };
  row.cards = p.majors.reduce((a, m) => a + PTS[m], 0);
  const TB = { wood: [3, 5, 7], clay: [3, 5, 7], reed: [2, 4, 5] }; const GRP = { joinery: 'wood', joinery2: 'wood', pottery: 'clay', pottery2: 'clay', basket: 'reed', basket2: 'reed' };
  let bonus = 0; for (const res of ['wood', 'clay', 'reed']) { const k = p.majors.filter(m => GRP[m] === res).length; if (!k) continue;
    const tier = u => u >= TB[res][2] ? 3 : u >= TB[res][1] ? 2 : u >= TB[res][0] ? 1 : 0; let best = 0; // reparte lo que se tiene entre las k copias
    if (k === 1) best = tier(p[res]); else { for (let u = 0; u <= p[res]; u++) best = Math.max(best, tier(u) + tier(p[res] - u)); } bonus += best; }
  row.bonus = bonus; row.begging = -3 * p.begging;
  row.total = Object.values(row).reduce((a, b) => a + b, 0); row.tb = p.wood + p.clay + p.reed + p.stone; return row;
}

function scoreChecks(s) {
  const mine = s.players.map(p => score2(s, p));
  s.players.forEach((p, i) => { const r = s.result.rows[i], m = mine[i];
    for (const k of Object.keys(m)) { if (k === 'tb') continue; ok('P-' + k, r[k] === m[k], () => p.name + ' ' + k + ' motor ' + r[k] + ' vs ' + m[k]); }
    ok('P-total', r.total === m.total, () => p.name + ' total ' + r.total + ' vs ' + m.total); ok('P-tb', r.tiebreak === m.tb, () => 'desempate ' + r.tiebreak + ' vs ' + m.tb); });
  const best = Math.max(...mine.map(m => m.total)); const cand = mine.map((m, i) => i).filter(i => mine[i].total === best); const tbm = Math.max(...cand.map(i => mine[i].tb)); const win = cand.filter(i => mine[i].tb === tbm).sort();
  ok('P-winners', J(s.result.winners.slice().sort()) === J(win), () => 'ganadores ' + J(s.result.winners) + ' vs ' + J(win));
  if (s.players.some(p => p.begging > 0)) ST.mendigos++;
  ST.mayores += s.players.reduce((a, p) => a + p.majors.length, 0);
}

/* ---------- (S) + (R) + (P) por partida ---------- */
function gameChecks() {
  const np = 1 + ri(6), gseed = 1000 + ri(900000), cards = ri(3) === 0, salt = 'g' + ri(1e6), st = np > 1 ? ri(np) : 0;
  ctx = '[np' + np + ' seed' + gseed + (cards ? ' cartas' : '') + ' ' + salt + ']'; ST.partidas++;
  const a = play(mkGame(np, gseed, cards, 0, st), salt, false);
  ok('S-terminates', a.over, 'la partida no termina');
  const b = play(mkGame(np, gseed, cards, 0, st), salt, true);
  ok('S-roundtrip', finalSig(a) === finalSig(b), () => 'estado final distinto tras serializar en cada paso');
  ok('S-log', J(a.log) === J(b.log), 'el registro difiere tras serializar');
  if (!cards && a.over) scoreChecks(a);
  if (np > 1 && a.over && !cards) { const k = 1 + ri(np - 1); const c = play(mkGame(np, gseed, cards, k, st), salt, false);
    ok('R-over', c.over, 'rotada no termina'); const ra = {}, rc = {}; a.players.forEach((p, i) => ra[p.name] = a.result.rows[i]); c.players.forEach((p, i) => rc[p.name] = c.result.rows[i]);
    for (const n in ra) ok('R-seat', J(ra[n]) === J(rc[n]), () => 'rotación ' + k + ' cambia la puntuación de ' + n + ' ' + J(ra[n]) + ' vs ' + J(rc[n])); }
}

/* ---------- (H) horneo ---------- */
function bakeChecks() {
  const np = 1 + ri(6); const s = (() => { const t = E.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed: 5, settings: { notices: false } }); return t; })();
  const p = s.players[0]; const all = Object.keys(E.MAJORS).filter(id => E.MAJORS[id].bake); const ch = [];
  for (const id of all) if (rnd() < 0.35) ch.push(id); p.majors = ch.slice(); ctx = '[horneo ' + ch.join(',') + ']';
  const kinds = {}; ch.forEach(id => { const g = E.MAJORS[id].grp; kinds[g] = (kinds[g] || 0) + 1; });
  // modelo propio: fuentes {tasa, cupo}
  const src = []; let freeRate = 0;
  if (kinds.fire || kinds.hearth) freeRate = kinds.hearth ? 3 : 2;           // «Fireplace 1 grano→2, Hearth 1→3, sin límite»
  for (let i = 0; i < (kinds.clayoven || 0); i++) src.push([5, 1]);          // Clay Oven: exactamente 1 grano → 5
  const so = kinds.stoneoven || 0; for (let i = 0; i < so; i++) src.push([so >= 2 ? 5 : 4, 2]);   // Stone Oven: hasta 2 → 4; con las dos copias «hasta 4 grano → 5 cada uno»
  for (let n = 0; n <= 9; n++) {
    // programación dinámica: f[i][g] = comida máxima con g granos usando las primeras i fuentes limitadas y el resto a freeRate
    let f = new Array(n + 1).fill(0).map((_, g) => g * freeRate); for (const [rate, cap] of src) { const nf = f.slice(); for (let g = 0; g <= n; g++) for (let u = 1; u <= Math.min(cap, g); u++) nf[g] = Math.max(nf[g], f[g - u] + u * rate); f = nf; }
    // cada grano da lo que dé la fuente que lo hornee: con tasa libre menor que 5 usar horno es siempre mejor; el DP ya lo maximiza
    // hornear n granos con fuentes limitadas sin tasa libre: sólo se pueden hornear hasta la suma de cupos
    const capTot = src.reduce((a, x) => a + x[1], 0); const maxN = freeRate > 0 ? n : Math.min(n, capTot); let best = 0; for (let g = 0; g <= maxN; g++) if (freeRate > 0 || g <= capTot) best = Math.max(best, f[g]);
    if (n <= maxN) { ok('H-bakeFood', E.bakeFood(p, n) === f[n], () => 'bakeFood(' + n + ') motor ' + E.bakeFood(p, n) + ' vs ' + f[n]); ST.hornos++; }
  }
  ok('H-canBake', E.canBake(p) === (freeRate > 0 || src.length > 0), 'canBake');
  // opciones de la acción de hornear
  if (p.majors.length) { p.grain = 1 + ri(8); s.stack = [{ t: 'bake', pid: 0, needAct: true }]; s.pending = null; E.run(s);
    const cap = (freeRate > 0 ? p.grain : Math.min(p.grain, src.reduce((a, x) => a + x[1], 0)));
    if (cap > 0) { ok('H-opts', s.pending && s.pending.kind === 'bake', 'no pregunta'); if (s.pending) { const ks = s.pending.options.filter(o => /^k\d+$/.test(o.id)).map(o => o.k); ok('H-ks', J(ks) === J(Array.from({ length: cap }, (_, i) => i + 1)), () => 'k ofrecidos ' + J(ks) + ' vs 1..' + cap); } } }
}

/* ---------- (F) alimentación: conjunto de estados finales ---------- */
function feedChecks() {
  const np = 1 + ri(6); const s0 = E.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed: 9, settings: { notices: false } }); s0.settings.cards = false;
  const p = s0.players[0]; const ids = Object.keys(E.MAJORS).filter(id => E.MAJORS[id].cook || E.MAJORS[id].craft); p.majors = ids.filter(() => rnd() < 0.3);
  p.grain = ri(3); p.veg = ri(3); p.animals = { sheep: ri(3), boar: ri(2), cattle: ri(2) }; p.wood = ri(3); p.clay = ri(3); p.reed = ri(3); p.stone = 0; p.food = ri(5); p.people = 2 + ri(4); p.newborn = ri(2) && p.people > 2 ? 1 : 0;
  const adult = np === 1 ? 3 : 2; const need = (p.people - p.newborn) * adult + p.newborn; p.begging = 0; ctx = '[alim need' + need + ' food' + p.food + ' ' + p.majors.join(',') + ']';
  // --- modelo propio: ítems convertibles ---
  const rate = { veg: 1, sheep: 0, boar: 0, cattle: 0 }; const CK = { fire1: [2, 2, 2, 3], fire2: [2, 2, 2, 3], fire3: [2, 2, 2, 3], hearth1: [3, 2, 3, 4], hearth2: [3, 2, 3, 4], hearth3: [3, 2, 3, 4] };
  for (const m of p.majors) if (CK[m]) { ['veg', 'sheep', 'boar', 'cattle'].forEach((k, i) => rate[k] = Math.max(rate[k], CK[m][i])); }
  const items = []; // [tipo, comida, cantidad]
  items.push(['grain', 1, p.grain]); items.push(['veg', rate.veg, p.veg]); for (const a of ['sheep', 'boar', 'cattle']) if (rate[a] > 0) items.push([a, rate[a], p.animals[a]]);
  const CR = { joinery: ['wood', 2], joinery2: ['wood', 2], pottery: ['clay', 2], pottery2: ['clay', 2], basket: ['reed', 3], basket2: ['reed', 3] };
  const crafts = p.majors.filter(m => CR[m] && p[CR[m][0]] > 0).map(m => ({ id: m, res: CR[m][0], food: CR[m][1] }));
  // el modelo: conjunto de estados finales alcanzables. Una secuencia termina cuando comida >= need (se paga) o se elige mendigar con comida < need.
  const expect = new Set(); const f0 = p.food;
  const rec = (idx, counts, craftUsed, food, last) => {
    // generar todas las multiconjuntos: elegir cuántos de cada tipo y qué artesanías (cada una una vez, y sólo si queda recurso: se cuentan por recurso)
    if (idx === items.length + crafts.length) {
      // multiconjunto fijado: food total = f0 + suma. Terminal «paga» si f0+suma>=need y existe un orden con el último elemento que lo cruza: f0 + suma - x < need para algún x del multiconjunto
      const picked = []; items.forEach((it, i) => { for (let k = 0; k < counts[i]; k++) picked.push(it[1]); }); crafts.forEach((c, i) => { if (craftUsed[i]) picked.push(c.food); });
      const tot = f0 + picked.reduce((a, b) => a + b, 0);
      const sig = (beg, foodLeft) => J({ g: p.grain - (counts[0] || 0), v: p.veg - counts[1], an: [p.animals.sheep, p.animals.boar, p.animals.cattle].map((x, k) => { const nm = ['sheep', 'boar', 'cattle'][k]; const j = items.findIndex(it => it[0] === nm); return x - (j >= 0 ? counts[j] : 0); }), cr: crafts.map((c, i) => craftUsed[i] ? 1 : 0), beg, food: foodLeft });
      if (tot >= need) { if (picked.length === 0 || picked.some(x => tot - x < need)) expect.add(sig(0, tot - need)); }
      else expect.add(sig(need - tot, 0));
      return;
    }
    if (idx < items.length) { for (let k = 0; k <= items[idx][2]; k++) { const c = counts.slice(); c[idx] = k; rec(idx + 1, c, craftUsed, 0, 0); } }
    else { const ci = idx - items.length; for (const u of [0, 1]) { const cu = craftUsed.slice(); cu[ci] = u; rec(idx + 1, counts, cu, 0, 0); } }
  };
  // los recursos de artesanía: el mismo recurso con dos copias (Joinery y Joinery2) cada una convierte 1 de madera: sólo válido si hay madera para ambas
  const resNeed = (cu) => { const need2 = {}; crafts.forEach((c, i) => { if (cu[i]) need2[c.res] = (need2[c.res] || 0) + 1; }); return Object.keys(need2).every(r => p[r] >= need2[r]); };
  const rec2 = rec; void rec2;
  const counts0 = new Array(items.length).fill(0); // ítems sin convertir contra convertidos; ver rec
  rec(0, counts0, new Array(crafts.length).fill(0), 0, 0);
  // filtrar multiconjuntos de artesanía que exceden el recurso (rec no lo valida): recomputar con validación
  expect.clear();
  const recV = (idx, counts, cu) => {
    if (idx === items.length + crafts.length) { if (!resNeed(cu)) return; const picked = []; items.forEach((it, i) => { for (let k = 0; k < counts[i]; k++) picked.push(it[1]); }); crafts.forEach((c, i) => { if (cu[i]) picked.push(c.food); });
      const tot = f0 + picked.reduce((a, b) => a + b, 0);
      const sig = (beg, foodLeft) => J({ g: p.grain - (counts[0] || 0), v: p.veg - counts[1], an: ['sheep', 'boar', 'cattle'].map(nm => { const j = items.findIndex(it => it[0] === nm); return p.animals[nm] - (j >= 0 ? counts[j] : 0); }), cr: crafts.map((c, i) => cu[i] ? 1 : 0), beg, food: foodLeft });
      if (tot >= need) { if (f0 >= need ? picked.length === 0 : picked.some(x => tot - x < need)) expect.add(sig(0, tot - need)); } else expect.add(sig(need - tot, 0)); return; }
    if (idx < items.length) { for (let k = 0; k <= items[idx][2]; k++) { const c = counts.slice(); c[idx] = k; recV(idx + 1, c, cu); } } else { const ci = idx - items.length; for (const u of [0, 1]) { const x = cu.slice(); x[ci] = u; recV(idx + 1, counts, x); } } };
  recV(0, counts0, new Array(crafts.length).fill(0));
  // --- motor: DFS por todas las opciones ---
  const got = new Set(); let nodes = 0;
  const craftIdx = id => crafts.findIndex(c => c.id === id);
  const dfs = (s) => { if (nodes++ > 60000) return; const q = s.players[0];
    if (!s.pending || s.pending.kind !== 'feed') { // terminó
      const sig = J({ g: q.grain, v: q.veg, an: [q.animals.sheep, q.animals.boar, q.animals.cattle], cr: crafts.map(c => q.usedHarvestCraft[c.id] ? 1 : 0), beg: q.begging, food: q.food }); got.add(sig); return; }
    for (let i = 0; i < s.pending.options.length; i++) { const t = JSON.parse(J(s)); E.choose(t, i); dfs(t); } };
  const root = JSON.parse(J(s0)); root.stack = [{ t: 'feed', pid: 0, need }]; root.pending = null; root.phase = 'work'; root.round = 5; E.run(root);
  dfs(root); ST.alim++; ST.estadosFinales += got.size;
  if (nodes <= 60000) { const miss = [...expect].filter(x => !got.has(x)), extra = [...got].filter(x => !expect.has(x));
    ok('F-final-states', !miss.length && !extra.length, () => 'faltan ' + miss.length + ' sobran ' + extra.length + ' falta: ' + miss[0] + ' sobra: ' + extra[0] + ' estado ' + J({ g: p.grain, v: p.veg, an: p.animals, w: p.wood, c: p.clay, r: p.reed, rate, crafts })); }
}

/* ---------- (T) desempate: mismos puntos, distinto material de construcción ---------- */
function tieChecks() {
  const np = 2 + ri(5); const s = E.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed: 3, settings: { notices: false } }); s.settings.cards = false; ctx = '[desempate np' + np + ']';
  const base = ri(3); s.players.forEach(p => { p.wood = 0; p.clay = 0; p.reed = 0; p.stone = 0; p.food = ri(3); }); const res = ['wood', 'clay', 'reed', 'stone'];
  const amts = s.players.map(() => ri(3)); s.players.forEach((p, i) => { p[res[ri(4)]] += amts[i]; }); void base; // los recursos distintos pero sin llegar a bonus (no hay mayores de artesanía)
  const r = E.score(s); const tb = s.players.map(p => p.wood + p.clay + p.reed + p.stone), tot = r.rows.map(x => x.total);
  const best = Math.max(...tot), c = tot.map((x, i) => i).filter(i => tot[i] === best), tbm = Math.max(...c.map(i => tb[i])), w = c.filter(i => tb[i] === tbm);
  ok('T-winners', J(r.winners.slice().sort()) === J(w), () => 'ganadores ' + J(r.winners) + ' vs ' + J(w) + ' tb ' + J(tb)); ok('T-order0', tot[r.order[0]] === best && tb[r.order[0]] === tbm, 'orden: el primero no es el mejor'); }
const t0 = Date.now();
for (let i = 0; i < N * 6; i++) tieChecks();
for (let i = 0; i < N; i++) { gameChecks(); }
for (let i = 0; i < N * 8; i++) bakeChecks();
for (let i = 0; i < N * 4; i++) feedChecks();
console.log(J({ comprobaciones: checks, ...ST, seg: Math.round((Date.now() - t0) / 1000) }));
const ids = Object.keys(V); if (!ids.length) console.log('SIN VIOLACIONES'); else ids.forEach(k => console.log('  VIOLACIÓN ' + k + ' x' + V[k] + ' :: ' + S[k]));
