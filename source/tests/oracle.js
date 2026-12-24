'use strict';
/* ORÁCULO DE REGLAS (independiente del motor). Los valores esperados salen del texto del reglamento (007/008) y de la expansión 5-6 (010),
   NO del código del motor. El motor se instrumenta solo con ganchos de observación (turn/round/home/fieldPhase/prebreed/afterHarvest).
   Uso: node tests/oracle.js <segundos> [semilla] [MUT=regla]   (partidas sin cartas, IA vs IA y aleatorio) */
const fs = require('fs'), path = require('path');
const EP = path.resolve(__dirname, '../src/engine.js');
let src = fs.readFileSync(EP, 'utf8');
function inject(a, b) { if (!src.includes(a)) throw new Error('hook not found: ' + a); src = src.replace(a, b); }
inject('function work(s) {', "function work(s) { if (global.__OR) __OR('turn', s);");
inject('function home(s) {', "function home(s) { if (global.__OR) __OR('home', s);");
inject("s.phase = 'work'; s.turn = s.start; return;", "if (global.__OR) __OR('round', s); s.phase = 'work'; s.turn = s.start; return;");
inject("H(s, 'fieldPhase', { round: s.round });", "H(s, 'fieldPhase', { round: s.round }); if (global.__OR) __OR('fieldPhase', s);");
inject("if (f.step === 2) {\n      s.stack.pop();", "if (f.step === 2) {\n      if (global.__OR) __OR('prebreed', s);\n      s.stack.pop();");
inject('function afterHarvest(s) {', "function afterHarvest(s) { if (global.__OR) __OR('afterHarvest', s);");
const MUT = (process.env.MUT || '');
if (MUT === 'feed') inject('need = (p.people - p.newborn) * adult + p.newborn * 1', 'need = (p.people - p.newborn) * adult + p.newborn * 2');
if (MUT === 'breed') inject('const cand = ANI.filter(a => p.animals[a] >= 2);', 'const cand = ANI.filter(a => p.animals[a] >= 3);');
if (MUT === 'room') inject("const base = { [m]: 5, reed: 2 };", "const base = { [m]: 5, reed: 1 };");
const m = { exports: {} }; new Function('module', 'exports', 'require', src).call(null, m, m.exports, require);
const E = m.exports; require.cache[EP] = { id: EP, filename: EP, loaded: true, exports: E };
const AI = require('../src/ai.js'); const W = require('../ai/weights_state.json');
const WTS = { easy: W.snap.easy, medium: W.snap.medium, hard: W.w };

const V = {}, SAMP = {}; let nchecks = 0;
const viol = (id, msg) => { V[id] = (V[id] || 0) + 1; if (!SAMP[id]) SAMP[id] = msg + ' [seed ' + O.seed + ' np' + O.np + ' r' + (O.s ? O.s.round : '?') + ']'; };
const canon = x => x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, k) => { o[k] = canon(x[k]); return o; }, {}) : Array.isArray(x) ? x.map(canon) : x;
const eq = (id, a, b, ctx) => { nchecks++; if (JSON.stringify(canon(a)) !== JSON.stringify(canon(b))) viol(id, 'esperado ' + JSON.stringify(b) + ' motor ' + JSON.stringify(a) + (ctx ? ' ' + ctx : '')); };
const ok = (id, c, msg) => { nchecks++; if (!c) viol(id, msg); };

/* ---------- datos del reglamento (independientes) ---------- */
const HARV = [4, 7, 9, 11, 13, 14];
const STAGE_OF = r => r <= 4 ? 1 : r <= 7 ? 2 : r <= 9 ? 3 : r <= 11 ? 4 : r <= 13 ? 5 : 6;
const STAGE_CARDS = { 1: ['Fencing', 'Grain Utilization', 'Sheep Market', 'Major Improvement'], 2: ['Basic Wish for Children', 'House Redevelopment', 'Western Quarry'], 3: ['Pig Market', 'Vegetable Seeds'], 4: ['Cattle Market', 'Eastern Quarry'], 5: ['Cultivation', 'Urgent Wish for Children'], 6: ['Farm Redevelopment'] };
const RATE = (np, name) => { // acumulación por ronda según reglamento / apéndice / expansión
  const t = { 'Clay Pit': { clay: 1 }, 'Reed Bank': { reed: 1 }, 'Fishing': { food: 1 }, 'Sheep Market': { sheep: 1 }, 'Western Quarry': { stone: 1 }, 'Pig Market': { boar: 1 }, 'Cattle Market': { cattle: 1 }, 'Eastern Quarry': { stone: 1 }, 'Meeting Place': { food: 1 } }; // appendix 1: without hand cards the Meeting Place accumulates 1 food
  if (name === 'Forest') return { wood: np === 1 ? 2 : 3 };
  if (name === 'Grove') return { wood: 2 };
  if (name === 'Hollow') return np === 3 ? { clay: 1 } : np === 4 ? { clay: 2 } : { clay: 3 };
  if (name === 'Copse') return { wood: 1 };
  if (name === 'Traveling Players') return { food: 1 };
  if (name === 'Riverbank Forest') return { wood: 1 };
  return t[name] || null;
};
const NAMES_BY_NP = np => { const sj = np <= 4 ? ['Side Job'] : []; const b = sj.concat(['Farm Expansion', 'Meeting Place', 'Grain Seeds', 'Farmland', 'Lessons', 'Day Laborer', 'Forest', 'Clay Pit', 'Reed Bank', 'Fishing']);
  if (np === 3) return b.concat(['Grove', 'Hollow', 'Resource Market', 'Lessons']);
  if (np === 4) return b.concat(['Copse', 'Grove', 'Hollow', 'Resource Market', 'Lessons', 'Traveling Players']);
  if (np >= 5) { const x = b.concat(['Lessons', 'Copse', 'Lessons', 'Modest Wish for Children', 'House Building', 'Traveling Players', 'Riverbank Forest', 'Grove', 'Hollow', 'Resource Market', 'Animal Market']); return np === 6 ? x.concat(['Farm Supplies', 'Resource Trade', 'Corral', 'Side Job', 'Improvement']) : x; }
  return b; };
const MAJ = { // coste [recurso: n], puntos — reglamento p.10 y apéndice; 6 jug.: copias de la expansión
  fire1: [{ clay: 2 }, 1], fire2: [{ clay: 3 }, 1], hearth1: [{ clay: 4 }, 1], hearth2: [{ clay: 5 }, 1], clayoven: [{ clay: 3, stone: 1 }, 2], stoneoven: [{ clay: 1, stone: 3 }, 3],
  joinery: [{ wood: 2, stone: 2 }, 2], pottery: [{ clay: 2, stone: 2 }, 2], basket: [{ reed: 2, stone: 2 }, 2], well1: [{ wood: 1, stone: 3 }, 4],
  fire3: [{ clay: 4 }, 1], hearth3: [{ clay: 6 }, 1], clayoven2: [{ clay: 4, stone: 1 }, 2], stoneoven2: [{ clay: 2, stone: 3 }, 3], joinery2: [{ wood: 2, stone: 3 }, 2], pottery2: [{ clay: 2, stone: 3 }, 2], basket2: [{ reed: 2, stone: 3 }, 2], well2: [{ clay: 1, stone: 3 }, 4] };
const KIND = id => id.replace(/[0-9]+$/, '').replace('fire', 'fire').replace('hearth', 'hearth');
/* hornear: grano -> comida (reglamento p.10 + expansión 5-6) */
function bakeMax(majors, n) {
  const c = k => majors.filter(id => KIND(id) === k).length;
  let base = c('hearth') ? 3 : c('fire') ? 2 : 0; const slots = [];
  const co = c('clayoven'), so = c('stoneoven');
  for (let i = 0; i < co; i++) slots.push(5);
  for (let i = 0; i < so * 2; i++) slots.push(so >= 2 ? 5 : 4); // dos Stone Oven: hasta 4 grano a 5 comida cada uno
  slots.sort((a, b) => b - a); let f = 0; for (let i = 0; i < n; i++) f += Math.max(slots[i] || 0, base); return { food: f, max: base ? 1e9 : slots.length };
}
const COOK = majors => { const c = k => majors.some(id => KIND(id) === k); const r = { veg: 1, sheep: 0, boar: 0, cattle: 0 }; if (c('fire')) { r.veg = 2; r.sheep = 2; r.boar = 2; r.cattle = 3; } if (c('hearth')) { r.veg = 3; r.sheep = 2; r.boar = 3; r.cattle = 4; } return r; };

/* geometría de la granja (5 columnas x 3 filas): vallas h: r*5+c (0..19), v: 20+r*6+c */
const COLS = 5, ROWS = 3, nb = i => { const r = Math.floor(i / 5), c = i % 5, o = []; if (r > 0) o.push(i - 5); if (r < 2) o.push(i + 5); if (c > 0) o.push(i - 1); if (c < 4) o.push(i + 1); return o; };
function edgeOf(a, b) { if (Math.abs(a - b) === 1) { const r = Math.floor(a / 5), c = Math.max(a % 5, b % 5); return 20 + r * 6 + c; } const r = Math.max(Math.floor(a / 5), Math.floor(b / 5)), c = a % 5; return r * 5 + c; }
function pastureRegions(p) { // regiones cerradas de casillas libres (sin tile) rodeadas solo por vallas
  const seen = new Array(15).fill(false), out = [];
  for (let i = 0; i < 15; i++) { if (seen[i] || p.cells[i] !== 0) continue; const st = [i], reg = []; seen[i] = true; let open = false;
    while (st.length) { const a = st.pop(); reg.push(a); const r = Math.floor(a / 5), c = a % 5;
      const sides = [[r > 0, a - 5, r * 5 + c], [r < 2, a + 5, (r + 1) * 5 + c], [c > 0, a - 1, 20 + r * 6 + c], [c < 4, a + 1, 20 + r * 6 + c + 1]];
      for (const [inb, n, e] of sides) { if (p.fence[e]) continue; if (!inb || p.cells[n] !== 0) { open = true; continue; } if (!seen[n]) { seen[n] = true; st.push(n); } } }
    if (!open) out.push(reg); }
  return out; }
function capacityOK(p, need) { // fuerza bruta independiente
  const regs = pastureRegions(p), caps = regs.map(g => 2 * g.length * Math.pow(2, g.filter(c => p.stable[c]).length));
  const inP = new Set(); regs.forEach(g => g.forEach(c => inP.add(c))); let singles = 1; for (let i = 0; i < 15; i++) if (p.stable[i] && !inP.has(i)) singles++;
  const nd = [need.sheep, need.boar, need.cattle];
  const rec = (k, r) => { if (k === caps.length) return r[0] + r[1] + r[2] <= singles; for (let t = -1; t < 3; t++) { const nr = r.slice(); if (t >= 0) nr[t] = Math.max(0, nr[t] - caps[k]); if (rec(k + 1, nr)) return true; } return false; };
  return rec(0, nd); }

/* ---------- estado del oráculo ---------- */
let O = null;
const snap = s => JSON.parse(JSON.stringify({ round: s.round, start: s.start, spaces: s.spaces, players: s.players.map(p => ({ id: p.id, food: p.food, wood: p.wood, clay: p.clay, reed: p.reed, stone: p.stone, grain: p.grain, veg: p.veg, animals: p.animals, house: p.house, cells: p.cells, stable: p.stable, fence: p.fence, fields: p.fields, fencesLeft: p.fencesLeft, stablesLeft: p.stablesLeft, people: p.people, newborn: p.newborn, begging: p.begging, majors: p.majors, placed: p.placed })), supplyMajors: s.supplyMajors }));
const nRooms = p => p.cells.filter(c => c === 1).length, nFields = p => p.cells.filter(c => c === 2).length, nFences = p => p.fence.reduce((a, b) => a + b, 0), nStables = p => p.stable.reduce((a, b) => a + b, 0);
const R = ['wood', 'clay', 'reed', 'stone', 'food', 'grain', 'veg'];
const dl = (a, b) => { const d = {}; for (const r of R) if (b[r] !== a[r]) d[r] = b[r] - a[r]; return d; };
const dn = (a, b) => b.animals.sheep + b.animals.boar + b.animals.cattle - a.animals.sheep - a.animals.boar - a.animals.cattle;
function gainsMatch(id, d, allowed) { nchecks++; const key = JSON.stringify(Object.keys(d).sort().map(k => [k, d[k]])); const okk = allowed.some(a => JSON.stringify(Object.keys(a).filter(k => a[k]).sort().map(k => [k, a[k]])) === key); if (!okk) viol(id, 'delta ' + JSON.stringify(d) + ' no está entre ' + JSON.stringify(allowed)); }
const hasCook = p => p.majors.some(id => ['fire', 'hearth'].includes(KIND(id)));

function evalAction(a, post) {
  const sp = a.space, P0 = a.pre.players[a.pid], P1 = post.players[a.pid], S0 = a.pre.spaces[sp], d = dl(P0, P1), np = O.np;
  const name = S0.name;
  // ocupación: sólo esa persona, el espacio estaba libre y desbloqueado
  ok('SPC-free', S0.occ.length === 0 && !S0.blocked, name + ' estaba ocupado/bloqueado'); ok('SPC-occupant', post.spaces[sp].occ.includes(a.pid), name + ' no registra la persona');
  eq('SPC-placed', P1.placed, P0.placed + 1 + (P1.people - P0.people), name);
  const acc = RATE(np, name) || (sp === 'copseV' ? { wood: 1 } : null);
  const goods = S0.goods || {}; const gd = {}; for (const k in goods) if (goods[k]) gd[k] = goods[k];
  if (acc) { eq('ACC-vaciar', post.spaces[sp].goods && Object.values(post.spaces[sp].goods).reduce((x, y) => x + y, 0), 0, name); O.exp[sp] = {}; }
  const animGoods = ['sheep', 'boar', 'cattle'].some(k => gd[k]);
  const resOnly = {}; for (const k in gd) if (!['sheep', 'boar', 'cattle'].includes(k)) resOnly[k] = gd[k];
  const rm0 = nRooms(P0), rm1 = nRooms(P1);
  switch (sp) {
    case 'grainSeeds': eq('GRAINSEEDS', d, { grain: 1 }); break;
    case 'vegSeeds': eq('VEGSEEDS', d, { veg: 1 }); break;
    case 'dayLaborer': eq('DAYLAB', d, { food: 2 }); break;
    case 'resMarket3': gainsMatch('RESMKT3', d, [{ reed: 1, food: 1 }, { stone: 1, food: 1 }]); break;
    case 'resMarket4': eq('RESMKT4', d, { reed: 1, stone: 1, food: 1 }); break;
    case 'resMarketV': eq('RESMKT2V', d, { stone: 1, food: 1 }); break;
    case 'resMarket5': eq('RESMKT5', d, { wood: 1, reed: 1, stone: 1 }); break;
    case 'resTrade': gainsMatch('RESTRADE', d, [{ food: 1, reed: 1, wood: 1 }, { food: 1, reed: 1, clay: 1 }, { food: 1, stone: 1, wood: 1 }, { food: 1, stone: 1, clay: 1 }]); break;
    case 'riverbank': { const e = Object.assign({}, resOnly); e.reed = (e.reed || 0) + 1; eq('RIVERBANK', d, e); break; }
    case 'meetingPlace': eq('MEETING-start', post.start, a.pid); eq('MEETING-res', d, resOnly); break;
    case 'farmland': eq('FARMLAND-n', nFields(P1), nFields(P0) + 1); eq('FARMLAND-res', d, {}); checkNewField(a, P0, P1); break;
    case 'farmExpansion': case 'houseBuilding': checkBuild(a, P0, P1, d, sp === 'houseBuilding'); break;
    case 'fencing': checkFence(a, P0, P1, d); break;
    case 'grainUtil': checkSowBake(a, P0, P1, d, true, true); break;
    case 'cultivation': checkSowBake(a, P0, P1, d, true, false, true); break;
    case 'houseRedev': case 'farmRedev': checkReno(a, P0, P1, d, sp); break;
    case 'majorImp': case 'improvement6': checkMajor(a, P0, P1, d); break;
    case 'basicWish': case 'modestWish': case 'urgentWish': case 'modestWishV': checkWish(a, P0, P1, sp); break;
    case 'animalMarket': checkAnimalMkt(a, P0, P1, d); break;
    case 'corral': checkCorral(a, P0, P1, d); break;
    case 'farmSupplies': { const f = nFields(P1) - nFields(P0), g = P1.grain - P0.grain; ok('FARMSUPPLIES', [0, 1].includes(f) && [0, 1].includes(g) && f + g >= 1 && P1.food - P0.food === -(f + g), 'plow ' + f + ' grain ' + g + ' food ' + (P1.food - P0.food)); break; }
    case 'sideJob': { const st = nStables(P1) - nStables(P0); ok('SIDEJOB', st >= 0 && st <= 1, 'stables ' + st); break; }
    default:
      if (acc && !animGoods) eq('ACC-' + sp, d, resOnly);
      else if (acc && animGoods) { // mercados: 1 animal, alojado, cocinado o devuelto
        const ng = Object.values(gd).reduce((x, y) => x + y, 0); ok('ACC-' + sp, dn(P0, P1) <= ng, 'animales ' + dn(P0, P1) + ' de ' + ng); if (!hasCook(P0)) eq('ACC-food-' + sp, d, {});
      }
  }
  if (acc && !animGoods && sp !== 'riverbank') { /* ya comprobado */ }
}
function checkNewField(a, P0, P1) { const c = P1.cells.findIndex((v, i) => v === 2 && P0.cells[i] !== 2); if (c < 0) return;
  const inP = new Set(); pastureRegions(P0).forEach(g => g.forEach(x => inP.add(x)));
  ok('PLOW-empty', P0.cells[c] === 0 && !P0.stable[c] && !inP.has(c), 'campo en casilla usada ' + c + ' tile ' + P0.cells[c] + ' estable ' + P0.stable[c]);
  if (nFields(P0) > 0) ok('PLOW-adj', nb(c).some(n => P0.cells[n] === 2), 'campo no adyacente ' + c); }
function checkBuild(a, P0, P1, d, houseOnly) {
  const rNew = nRooms(P1) - nRooms(P0), sNew = nStables(P1) - nStables(P0), mat = P0.house;
  const exp = {}; if (rNew) { exp[mat] = -5 * rNew; exp.reed = -2 * rNew; } if (sNew) exp.wood = (exp.wood || 0) - 2 * sNew;
  const e2 = {}; for (const k in exp) if (exp[k]) e2[k] = exp[k]; eq('BUILD-cost', d, e2, 'rooms ' + rNew + ' stables ' + sNew + ' house ' + mat);
  ok('BUILD-nonempty', rNew + sNew > 0, 'acción de construir sin construir'); if (houseOnly) ok('HOUSEBUILD-nostables', sNew === 0, 'stables en House Building');
  P1.cells.forEach((v, i) => { if (v === 1 && P0.cells[i] !== 1) { ok('ROOM-adj', nb(i).some(n => P1.cells[n] === 1 && (P0.cells[n] === 1 || true)), 'habitación no adyacente'); ok('ROOM-free', P0.cells[i] === 0 && !P0.stable[i], 'habitación sobre casilla usada ' + i); } });
  P1.stable.forEach((v, i) => { if (v && !P0.stable[i]) ok('STABLE-tile', P1.cells[i] === 0, 'establo sobre tile'); });
  ok('STABLE-max', nStables(P1) <= 4, 'más de 4 establos'); }
function checkFence(a, P0, P1, d) { const n = nFences(P1) - nFences(P0); eq('FENCE-cost', d, n ? { wood: -n } : {}); ok('FENCE-nonempty', n > 0, 'Fencing sin vallas'); ok('FENCE-max', nFences(P1) <= 15, '>15 vallas'); fenceStructure(a, P0, P1); }
function fenceStructure(a, P0, P1) { // toda valla nueva debe formar parte del borde de una región cerrada (pasto completo); pastos contiguos
  const regs = pastureRegions(P1); const inR = new Set(); regs.forEach(g => g.forEach(c => inR.add(c)));
  for (let e = 0; e < 38; e++) { if (!P1.fence[e] || P0.fence[e]) continue; let adj = []; if (e < 20) { const r = Math.floor(e / 5), c = e % 5; if (r > 0) adj.push((r - 1) * 5 + c); if (r < 3) adj.push(r * 5 + c); } else { const q = e - 20, r = Math.floor(q / 6), c = q % 6; if (c > 0) adj.push(r * 5 + c - 1); if (c < 5) adj.push(r * 5 + c); }
    ok('FENCE-closed', adj.some(x => inR.has(x)), 'valla ' + e + ' no cierra un pasto'); }
  const cells = []; regs.forEach(g => cells.push(...g)); if (cells.length) { const set = new Set(cells), seen = new Set([cells[0]]), st = [cells[0]]; while (st.length) { const x = st.pop(); for (const n of nb(x)) if (set.has(n) && !seen.has(n)) { seen.add(n); st.push(n); } } ok('FENCE-contiguous', seen.size === cells.length, 'pastos no contiguos'); }
  P1.cells.forEach((v, i) => { if (v !== 0 && inR.has(i)) viol('FENCE-tile', 'pasto sobre tile'); }); }
function sownList(P0, P1) { const out = []; for (const k in P1.fields) { const f1 = P1.fields[k], f0 = P0.fields[k]; if (!f0 || (f0.n === 0 && f1.n > 0) || f1.n > f0.n) out.push([k, f1]); } return out; }
function checkSowBake(a, P0, P1, d, canSow, canBake, plow) {
  const nf = nFields(P1) - nFields(P0); if (plow) ok('CULT-plow', nf === 0 || nf === 1, 'plow ' + nf); else eq('GU-noplow', nf, 0);
  if (nf === 1) { const c = P1.cells.findIndex((v, i) => v === 2 && P0.cells[i] !== 2); checkNewField(a, P0, P1); }
  const sown = sownList(P0, P1); let sg = 0, sv = 0; for (const [k, f] of sown) { if (f.crop === 'grain') { eq('SOW-grain3', f.n, 3); sg++; } else { eq('SOW-veg2', f.n, 2); sv++; } }
  for (const [k] of sown) ok('SOW-wasempty', !P0.fields[k] || P0.fields[k].n === 0, 'campo ya sembrado ' + k);
  const gl = P0.grain - P1.grain, vl = P0.veg - P1.veg; ok('SOW-veg', vl === sv, 'hortaliza usada ' + vl + ' sembrada ' + sv);
  const baked = gl - sg; ok('BAKE-neg', baked >= 0, 'grano negativo'); const foodGain = P1.food - P0.food;
  if (!canBake) { eq('CULT-nobake', foodGain, 0); return; }
  if (baked > 0) { const bm = bakeMax(P0.majors, baked); ok('BAKE-possible', baked <= bm.max, 'hornea ' + baked + ' con capacidad ' + bm.max + ' majors ' + P0.majors + ' grano antes ' + P0.grain + ' sembrado ' + sg + ' space ' + a.space + ' trace ' + JSON.stringify(a.trace)); eq('BAKE-food', foodGain, bm.food, 'grano ' + baked + ' majors ' + P0.majors); } else eq('BAKE-0', foodGain, 0); }
function checkReno(a, P0, P1, d, sp) {
  const from = P0.house, to = from === 'wood' ? 'clay' : from === 'clay' ? 'stone' : null; const n = nRooms(P0);
  ok('RENO-possible', !!to, 'reforma desde piedra'); eq('RENO-house', P1.house, to);
  const dd = {}; for (const k of ['wood', 'clay', 'reed', 'stone']) dd[k] = d[k] || 0;
  const gained = P1.majors.filter(x => !P0.majors.includes(x)), lost = P0.majors.filter(x => !P1.majors.includes(x));
  if (gained.length && !lost.length) for (const k in MAJ[gained[0]][0]) dd[k] += MAJ[gained[0]][0][k];
  if (sp === 'farmRedev') dd.wood += (nFences(P1) - nFences(P0));
  const e = { wood: 0, clay: 0, reed: -1, stone: 0 }; e[to] = -n; eq('RENO-cost', dd, e, 'casa ' + from + '→' + to + ' hab ' + n);
  if (sp === 'farmRedev') fenceStructure(a, P0, P1); }
function checkMajor(a, P0, P1, d) {
  const gained = P1.majors.filter(x => !P0.majors.includes(x)), lost = P0.majors.filter(x => !P1.majors.includes(x));
  if (gained.length === 0) return; // jugó mejora menor / nada
  ok('MAJ-one', gained.length === 1, 'más de una mayor'); const id = gained[0]; ok('MAJ-supply', a.pre.supplyMajors[id], 'mayor no disponible ' + id); const UNDER = { fire3: 'fire2', hearth3: 'hearth2', clayoven2: 'clayoven', stoneoven2: 'stoneoven', joinery2: 'joinery', pottery2: 'pottery', basket2: 'basket', well2: 'well1' }; if (UNDER[id]) ok('MAJ-covered', !a.pre.supplyMajors[UNDER[id]], 'se construyó la copia tapada ' + id);
  if (lost.length) { ok('MAJ-exchange', lost.length === 1 && KIND(lost[0]) === 'fire' && KIND(id) === 'hearth', 'canje inválido ' + lost + '→' + id); const dd = {}; for (const k of ['wood', 'clay', 'reed', 'stone']) if (d[k]) dd[k] = d[k]; eq('MAJ-exchange-free', dd, {}); return; }
  const cost = MAJ[id][0]; const dd = {}; for (const k of ['wood', 'clay', 'reed', 'stone']) if (d[k]) dd[k] = d[k]; const e = {}; for (const k in cost) e[k] = -cost[k]; eq('MAJ-cost-' + id, dd, e);
  if (['clayoven', 'stoneoven', 'clayoven2', 'stoneoven2'].includes(id)) { const g = P0.grain - P1.grain; if (g > 0) eq('MAJ-oven-bake', P1.food - P0.food, bakeMax(P1.majors, g).food); } else eq('MAJ-nofood', d.food || 0, 0); }
function checkWish(a, P0, P1, sp) {
  const g = P1.people - P0.people; ok('WISH-grow', g === 1, 'crecimiento ' + g); if (sp !== 'urgentWish') ok('WISH-room', P0.people < nRooms(P0), 'sin sitio: personas ' + P0.people + ' habitaciones ' + nRooms(P0));
  ok('WISH-max5', P1.people <= 5, '>5 personas'); eq('WISH-newborn', P1.newborn, P0.newborn + 1);
  if (sp === 'modestWish' || sp === 'modestWishV') ok('WISH-modest-round', O.s.round >= 5, 'Modest Wish antes de ronda 5'); }
function checkAnimalMkt(a, P0, P1, d) { const dn1 = dn(P0, P1); ok('ANIMKT', dn1 <= 1, 'animales ' + dn1);
  if (!hasCook(P0)) { const f = d.food || 0; if (P0.food < 1 && ['cattle'].some(x => P1.animals[x] > P0.animals[x])) { ok('ANIMKT-cattle-pay', (d.grain || 0) + (d.veg || 0) < 0, 'ganado sin pagar comida'); return; } const ty = ['sheep', 'boar', 'cattle'].find(t => P1.animals[t] > P0.animals[t]); if (ty && !(P0.food < 1 && ty === 'cattle') && d.grain == null && d.veg == null) eq('ANIMKT-food-' + ty, f, ty === 'sheep' ? 1 : ty === 'boar' ? 0 : -1, JSON.stringify(P0.animals) + '→' + JSON.stringify(P1.animals) + ' food ' + P0.food + '→' + P1.food + ' majors ' + P0.majors); } }
function checkCorral(a, P0, P1, d) { const ty = ['sheep', 'boar', 'cattle'].find(t => P0.animals[t] === 0); ok('CORRAL', !!ty, 'tiene todos'); if (ty && !hasCook(P0)) ok('CORRAL-type', P1.animals[ty] - P0.animals[ty] <= 1 && ['sheep', 'boar', 'cattle'].every(t => t === ty || P1.animals[t] <= P0.animals[t]), 'tipo incorrecto: antes ' + JSON.stringify(P0.animals) + ' después ' + JSON.stringify(P1.animals) + ' food ' + d.food); }

/* ---------- ganchos del motor ---------- */
global.__OR = function (ev, s) {
  if (!global.__ORON || !O) return; O.s = s;
  if (ev === 'turn') { if (O.act) { evalAction(O.act, snap(s)); O.act = null; } }
  else if (ev === 'round') {
    const r = s.round, card = s.spaces[s.roundCards[r]]; O.peopleStart = s.players.map(p => p.people);
    ok('STAGE', STAGE_CARDS[STAGE_OF(r)].includes(card.name), 'ronda ' + r + ' carta ' + card.name + ' fuera de la etapa ' + STAGE_OF(r));
    const expectedRound = { 'Sheep Market': [1, 4], 'Pig Market': [8, 9], 'Cattle Market': [10, 11], 'Basic Wish for Children': [5, 7], 'House Redevelopment': [5, 7], 'Vegetable Seeds': [8, 9], 'Urgent Wish for Children': [12, 13], 'Farm Redevelopment': [14, 14], 'Western Quarry': [5, 7], 'Eastern Quarry': [10, 11], 'Cultivation': [12, 13] };
    const rg = expectedRound[card.name]; if (rg) ok('ROUNDRANGE', r >= rg[0] && r <= rg[1], card.name + ' en ronda ' + r);
    if (r === 1) { const present = Object.values(s.spaces).filter(x => !x.round && !x.tile).map(x => x.name).sort(), want = NAMES_BY_NP(s.np).slice().sort(); eq('SPACES-np' + s.np, present, want); }
    // acumulación (sombra independiente)
    for (const id in s.spaces) { const x = s.spaces[id]; if (x.round && !x.revealed) continue; const rt = RATE(s.np, x.name) || (id === 'copseV' ? { wood: 1 } : null); if (!rt) continue; O.exp[id] = O.exp[id] || {}; for (const k in rt) O.exp[id][k] = (O.exp[id][k] || 0) + rt[k]; }
    for (const id in s.spaces) { const x = s.spaces[id]; if (x.round && !x.revealed) continue; const rt = RATE(s.np, x.name) || (id === 'copseV' ? { wood: 1 } : null); if (!rt) continue; const g = {}; for (const k in x.goods) if (x.goods[k]) g[k] = x.goods[k]; const e = {}; for (const k in (O.exp[id] || {})) if (O.exp[id][k]) e[k] = O.exp[id][k]; eq('ACC-shadow-' + x.name, g, e, 'r' + r + ' ' + id); }
    O.usedRound = {};
  } else if (ev === 'home') {
    O.homeSnap = snap(s);
    // cada jugador colocó exactamente sus personas; enlazados y variante: un solo uso
    s.players.forEach((p, i) => eq('PLACE-all', O.homeSnap.players[i].placed, O.homeSnap.players[i].people, 'p' + i));
    const used = id => s.spaces[id].occ.length > 0;
    for (const pr of [['lessons5a', 'copse5'], ['lessons5b', 'modestWish'], ['houseBuilding', 'travelPl5']]) if (s.spaces[pr[0]]) ok('LINKED', !(used(pr[0]) && used(pr[1])), 'espacios enlazados ' + pr + ' ambos usados');
    const vt = Object.keys(s.spaces).filter(k => s.spaces[k].tile === 'vt'); ok('VARIANT-one', vt.filter(used).length <= 1, 'ficha variante usada >1 vez');
    for (const id of Object.keys(s.spaces)) ok('SPC-max1', s.spaces[id].occ.length <= 1, id + ' con ' + s.spaces[id].occ.length);
  } else if (ev === 'fieldPhase') {
    const H0 = O.homeSnap; s.players.forEach((p, i) => { const q = H0.players[i]; let g = 0, v = 0; for (const k in q.fields) { const f = q.fields[k]; if (f.n > 0) { if (f.crop === 'grain') g++; else v++; } const f1 = p.fields[k]; eq('HARV-field-' + i, f1 ? f1.n : 0, Math.max(0, f.n - 1)); }
      eq('HARV-grain-' + i, p.grain - q.grain, g); eq('HARV-veg-' + i, p.veg - q.veg, v); }); O.fp = snap(s);
  } else if (ev === 'prebreed') {
    const A = O.fp, Bp = snap(s); s.players.forEach((_, i) => { const a = A.players[i], b = Bp.players[i]; const cr = COOK(a.majors);
      const need = (a.people - O.newbornOf(a, i)) * (s.np === 1 ? 3 : 2) + O.newbornOf(a, i);
      let gain = (a.grain - b.grain) * 1 + (a.veg - b.veg) * cr.veg; for (const t of ['sheep', 'boar', 'cattle']) gain += (a.animals[t] - b.animals[t]) * cr[t];
      const craft = [['joinery', 'wood', 2], ['pottery', 'clay', 2], ['basket', 'reed', 3]]; for (const [k, res, f] of craft) { const cp = a.majors.filter(id => KIND(id) === k).length; const used = a[res] - b[res]; ok('CRAFT-limit-' + k, used >= 0 && used <= cp, 'artesanía ' + k + ' usada ' + used); gain += used * f; }
      const avail = a.food + gain; const begd = b.begging - a.begging;
      if (avail >= need) { eq('FEED-food-' + i, b.food, avail - need); eq('FEED-nobeg-' + i, begd, 0); } else { eq('FEED-beg-' + i, begd, need - avail, 'need ' + need + ' avail ' + avail); eq('FEED-food0-' + i, b.food, 0); } });
    O.pb = Bp;
  } else if (ev === 'afterHarvest') {
    const B = O.pb, A = snap(s); s.players.forEach((_, i) => { const b = B.players[i], a = A.players[i]; const cand = ['sheep', 'boar', 'cattle'].filter(t => b.animals[t] >= 2); const got = ['sheep', 'boar', 'cattle'].filter(t => a.animals[t] - b.animals[t] === 1);
      for (const t of ['sheep', 'boar', 'cattle']) { const dd = a.animals[t] - b.animals[t]; ok('BREED-delta-' + t, dd === 0 || (dd === 1 && cand.includes(t)), 'delta ' + dd + ' cand ' + cand); }
      const n = Object.assign({}, b.animals); got.forEach(t => n[t]++); ok('BREED-fits-' + i, capacityOK(b, n), 'nacidos no caben');
      // maximalidad: no se podría haber criado un tipo más
      const rest = cand.filter(t => !got.includes(t)); for (const t of rest) { const n2 = Object.assign({}, n); n2[t]++; ok('BREED-maximal-' + i, !capacityOK(b, n2), 'se podía criar ' + t + ' además'); } });
  }
};

/* ---------- bucle de partidas ---------- */
function mul(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const budget = (+process.argv[2] || 60) * 1000, seed0 = +process.argv[3] || 1; const t0 = Date.now(); let games = 0, steps = 0; const byNp = {};
while (Date.now() - t0 < budget) {
  const seed = seed0 + games++, rng = mul(seed * 7 + 3), np = 1 + Math.floor(rng() * 6), vt = np <= 4 && rng() < 0.35, mode = rng() < 0.3 ? 'rand' : 'ai';
  const lv = Array.from({ length: np }, () => ['easy', 'medium', 'hard'][Math.floor(rng() * 3)]); byNp[np] = (byNp[np] || 0) + 1;
  O = { seed, np, exp: {}, act: null, newbornOf: (p, i) => 0 };
  const s = E.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed, variantTile: vt, settings: { notices: false, cards: false } }); O.s = s;
  global.__ORON = true;
  // reglas de preparación (sin cartas)
  s.players.forEach((p, i) => { eq('SETUP-food', p.food, np === 1 ? 0 : i === s.start ? 2 : 3); eq('SETUP-people', p.people, 2); eq('SETUP-rooms', p.cells.map((c, k) => c === 1 ? k : -1).filter(x => x >= 0), [5, 10]); eq('SETUP-fences', p.fencesLeft, 15); eq('SETUP-stables', p.stablesLeft, 4); });
  const startPeople = {}; try {
    E.run(s); let n = 0; const peopleAtRound = {};
    O.newbornOf = (p, i) => Math.max(0, p.people - (O.peopleStart ? O.peopleStart[i] : p.people));
    while (s.pending && !s.over && n++ < 9000) {
      const pd = s.pending; global.__ORON = false; const i = mode === 'rand' ? Math.floor(rng() * pd.options.length) : AI.decide(s, WTS[lv[pd.pid]], lv[pd.pid], rng).i; global.__ORON = true;
      const o = pd.options[i]; if (pd.kind === 'place' && o.space) O.act = { pid: pd.pid, space: o.space, pre: snap(s) };
      if (O.act) (O.act.trace = O.act.trace || []).push(pd.kind + ':' + (o.label || o.id)); E.choose(s, i); steps++;
    }
    if (n >= 9000) viol('LOOP', 'límite de pasos'); O.s = s;
    ok('END-over', s.over && s.round === 14, 'la partida no terminó en la ronda 14'); }
  catch (e) { viol('EXC', String(e.stack).split('\n').slice(0, 3).join(' | ')); }
  global.__ORON = false;
}
console.log(JSON.stringify({ games, steps, byNp, checks: nchecks, mut: MUT || null }));
const ks = Object.keys(V).sort(); console.log(ks.length ? 'VIOLACIONES:' : 'SIN VIOLACIONES'); for (const k of ks) console.log(' ', k, V[k], '|', SAMP[k].slice(0, 260));
