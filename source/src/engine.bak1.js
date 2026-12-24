'use strict';
/* Agricola (Revised Edition) rules engine — pure JSON state, decision-driven.
   Sources: rulebook, appendix and 5-6 player expansion rules shipped inside the Workshop mod.
   Usage: s = newGame({players:[{name,human}], seed}); run(s); while(s.pending){ choose(s, idx); }  */
(function (root) {
  const RES = ['wood', 'clay', 'reed', 'stone', 'grain', 'veg', 'food'];
  const ANI = ['sheep', 'boar', 'cattle'];
  const ROWS = 3, COLS = 5, NC = 15;
  const COLORS = ['red', 'blue', 'green', 'yellow', 'purple', 'white'];

  /* ---------- rng ---------- */
  function rnd(s) { // mulberry32 on s.seed
    s.seed = (s.seed + 0x6D2B79F5) | 0; let t = s.seed;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(s, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  /* ---------- board geometry ---------- */
  const rc = i => [Math.floor(i / COLS), i % COLS];
  const idx = (r, c) => r * COLS + c;
  function nbrs(i) { const [r, c] = rc(i), o = []; if (r > 0) o.push(i - COLS); if (r < ROWS - 1) o.push(i + COLS); if (c > 0) o.push(i - 1); if (c < COLS - 1) o.push(i + 1); return o; }
  // fence edge ids: H edges 'h r c' r=0..3, c=0..4 (above cell r,c); V edges 'v r c' r=0..2, c=0..5 (left of cell r,c)
  const hE = (r, c) => r * COLS + c;               // 0..19
  const vE = (r, c) => 20 + r * (COLS + 1) + c;    // 20..37
  const NE = 38;
  function cellEdges(i) { const [r, c] = rc(i); return { n: hE(r, c), s: hE(r + 1, c), w: vE(r, c), e: vE(r, c + 1) }; }
  function edgeBetween(a, b) { const [ra, ca] = rc(a), [rb, cb] = rc(b); if (ra === rb) return vE(ra, Math.max(ca, cb)); return hE(Math.max(ra, rb), ca); }

  /* ---------- player / farm helpers ---------- */
  function newPlayer(i, name, human) {
    const p = {
      id: i, name, human: !!human, color: COLORS[i], food: 0, wood: 0, clay: 0, reed: 0, stone: 0, grain: 0, veg: 0,
      animals: { sheep: 0, boar: 0, cattle: 0 }, house: 'wood',
      cells: new Array(NC).fill(0),      // 0 free, 1 room, 2 field
      stable: new Array(NC).fill(0),
      fence: new Array(NE).fill(0),
      fields: {},                        // cell -> {crop, n}
      fencesLeft: 15, stablesLeft: 4, people: 2, placed: 0, newborn: 0, // people: total in play
      begging: 0, bonus: 0, majors: [], minors: [], occs: [], hand: { minor: [], occ: [] },
      occCount: 0, usedHarvestCraft: {}, flags: {}
    };
    p.cells[idx(1, 0)] = 1; p.cells[idx(2, 0)] = 1;
    return p;
  }
  const rooms = p => { let n = 0; for (let i = 0; i < NC; i++) if (p.cells[i] === 1) n++; return n; };
  const fieldCount = p => { let n = 0; for (let i = 0; i < NC; i++) if (p.cells[i] === 2) n++; return n; };

  // pastures: array of {cells:[], stables:n, cap}
  function pastures(p) {
    const seen = new Array(NC).fill(false), out = [];
    for (let i = 0; i < NC; i++) {
      if (seen[i] || p.cells[i] !== 0) continue;
      const st = [i], reg = []; seen[i] = true; let open = false;
      while (st.length) {
        const a = st.pop(); reg.push(a);
        const E = cellEdges(a), [r, c] = rc(a);
        const chk = (edge, inb, nb) => {
          if (p.fence[edge]) return;
          if (!inb) { open = true; return; }
          if (p.cells[nb] !== 0) { open = true; return; }
          if (!seen[nb]) { seen[nb] = true; st.push(nb); }
        };
        chk(E.n, r > 0, a - COLS); chk(E.s, r < ROWS - 1, a + COLS); chk(E.w, c > 0, a - 1); chk(E.e, c < COLS - 1, a + 1);
      }
      if (!open) { let ns = 0; reg.sort((x, y) => x - y); for (const a of reg) ns += p.stable[a]; out.push({ cells: reg, stables: ns, cap: reg.length * 2 * Math.pow(2, ns) }); }
    }
    return out;
  }
  function cellFenced(p, ps, i) { for (const q of ps) if (q.cells.includes(i)) return true; return false; }
  function unfencedStables(p, ps) { ps = ps || pastures(p); let n = 0; for (let i = 0; i < NC; i++) if (p.stable[i] && !cellFenced(p, ps, i)) n++; return n; }

  // capacity containers for animals
  function containers(s, p) {
    const ps = pastures(p), out = [];
    for (const q of ps) out.push({ kind: 'pasture', cap: q.cap, cells: q.cells });
    for (let i = 0; i < NC; i++) if (p.stable[i] && !cellFenced(p, ps, i)) out.push({ kind: 'stable', cap: 1, cells: [i], any: true });
    out.push({ kind: 'house', cap: 1, any: true });
    if (s && s.cardHooks && s.cardHooks.extraContainers) for (const c of s.cardHooks.extraContainers(s, p)) out.push(c);
    return out;
  }
  // can animals {sheep,boar,cattle} be accommodated? returns assignment or null
  function assign(s, p, need) {
    const cs = containers(s, p), n = cs.length, res = new Array(n).fill(null);
    const need0 = [need.sheep, need.boar, need.cattle];
    const total = need0[0] + need0[1] + need0[2]; if (total === 0) return res;
    // singles (cap 1 any / house) and pastures: DFS over pastures types, then singles fill leftover
    const pas = [], sing = [];
    cs.forEach((c, i) => (c.kind === 'pasture' || c.cap > 1 ? pas : sing).push(i));
    const typeNames = ANI;
    let found = null;
    function dfs(k, rem, asg) {
      if (found) return;
      if (k === pas.length) {
        const left = rem[0] + rem[1] + rem[2];
        let sc = 0; for (const i of sing) sc += cs[i].cap;
        if (left <= sc) { found = asg.slice(); }
        return;
      }
      const ci = pas[k], cap = cs[ci].cap;
      for (let t = -1; t < 3; t++) {
        if (t >= 0 && rem[t] <= 0) continue;
        const nr = rem.slice(); if (t >= 0) nr[t] = Math.max(0, nr[t] - cap);
        asg[k] = t; dfs(k + 1, nr, asg); if (found) return;
      }
    }
    dfs(0, need0.slice(), []);
    if (!found) return null;
    // build placement
    const place = cs.map(c => ({ ...c, type: null, n: 0 })); const rem = need0.slice();
    pas.forEach((ci, k) => { const t = found[k]; if (t >= 0) { const m = Math.min(rem[t], cs[ci].cap); place[ci].type = typeNames[t]; place[ci].n = m; rem[t] -= m; } });
    for (const i of sing) { for (let t = 0; t < 3; t++) if (rem[t] > 0) { place[i].type = typeNames[t]; place[i].n = 1; rem[t]--; break; } }
    return place;
  }
  const canHold = (s, p, need) => !!assign(s, p, need);

  /* ---------- improvements ---------- */
  const MAJORS = {
    fire1: { name: 'Fireplace', cost: { clay: 2 }, pts: 1, cook: { veg: 2, sheep: 2, boar: 2, cattle: 3 }, bake: { rate: 2 }, grp: 'fire' },
    fire2: { name: 'Fireplace', cost: { clay: 3 }, pts: 1, cook: { veg: 2, sheep: 2, boar: 2, cattle: 3 }, bake: { rate: 2 }, grp: 'fire' },
    hearth1: { name: 'Cooking Hearth', cost: { clay: 4 }, pts: 1, cook: { veg: 3, sheep: 2, boar: 3, cattle: 4 }, bake: { rate: 3 }, grp: 'hearth' },
    hearth2: { name: 'Cooking Hearth', cost: { clay: 5 }, pts: 1, cook: { veg: 3, sheep: 2, boar: 3, cattle: 4 }, bake: { rate: 3 }, grp: 'hearth' },
    clayoven: { name: 'Clay Oven', cost: { clay: 3, stone: 1 }, pts: 2, bake: { slots: 1, rate: 5 }, grp: 'clayoven', bakeNow: true },
    stoneoven: { name: 'Stone Oven', cost: { clay: 1, stone: 3 }, pts: 3, bake: { slots: 2, rate: 4 }, grp: 'stoneoven', bakeNow: true },
    joinery: { name: 'Joinery', cost: { wood: 2, stone: 2 }, pts: 2, craft: { res: 'wood', food: 2 }, bonus: { res: 'wood', t: [3, 5, 7] }, grp: 'joinery' },
    pottery: { name: 'Pottery', cost: { clay: 2, stone: 2 }, pts: 2, craft: { res: 'clay', food: 2 }, bonus: { res: 'clay', t: [3, 5, 7] }, grp: 'pottery' },
    basket: { name: "Basketmaker's Workshop", cost: { reed: 2, stone: 2 }, pts: 2, craft: { res: 'reed', food: 3 }, bonus: { res: 'reed', t: [2, 4, 5] }, grp: 'basket' },
    well1: { name: 'Well', cost: { wood: 1, stone: 3 }, pts: 4, well: true, grp: 'well' },
    // 5-6 player expansion (6-player game only): stacked beneath the matching base card
    fire3: { name: 'Fireplace', cost: { clay: 4 }, pts: 1, cook: { veg: 2, sheep: 2, boar: 2, cattle: 3 }, bake: { rate: 2 }, grp: 'fire', under: 'fire2' },
    hearth3: { name: 'Cooking Hearth', cost: { clay: 6 }, pts: 1, cook: { veg: 3, sheep: 2, boar: 3, cattle: 4 }, bake: { rate: 3 }, grp: 'hearth', under: 'hearth2' },
    clayoven2: { name: 'Clay Oven', cost: { clay: 4, stone: 1 }, pts: 2, bake: { slots: 1, rate: 5 }, grp: 'clayoven', bakeNow: true, under: 'clayoven' },
    stoneoven2: { name: 'Stone Oven', cost: { clay: 2, stone: 3 }, pts: 3, bake: { slots: 2, rate: 4 }, grp: 'stoneoven', bakeNow: true, under: 'stoneoven' },
    joinery2: { name: 'Joinery', cost: { wood: 2, stone: 3 }, pts: 2, craft: { res: 'wood', food: 2 }, bonus: { res: 'wood', t: [3, 5, 7] }, grp: 'joinery', under: 'joinery' },
    pottery2: { name: 'Pottery', cost: { clay: 2, stone: 3 }, pts: 2, craft: { res: 'clay', food: 2 }, bonus: { res: 'clay', t: [3, 5, 7] }, grp: 'pottery', under: 'pottery' },
    basket2: { name: "Basketmaker's Workshop", cost: { reed: 2, stone: 3 }, pts: 2, craft: { res: 'reed', food: 3 }, bonus: { res: 'reed', t: [2, 4, 5] }, grp: 'basket', under: 'basket' },
    well2: { name: 'Well', cost: { clay: 1, stone: 3 }, pts: 4, well: true, grp: 'well', under: 'well1' }
  };
  const BASE_MAJORS = ['fire1', 'fire2', 'hearth1', 'hearth2', 'clayoven', 'stoneoven', 'joinery', 'pottery', 'basket', 'well1'];

  /* ---------- action spaces ---------- */
  // t: 'p' permanent, 'a' accumulation; acc: goods added each round; link: blocked partner; minRound; stage card
  function spaceDefs(np) {
    const D = [];
    const add = (id, name, o) => D.push(Object.assign({ id, name, t: 'p' }, o || {}));
    add('farmExpansion', 'Farm Expansion'); add('meetingPlace', 'Meeting Place');
    add('grainSeeds', 'Grain Seeds'); add('farmland', 'Farmland'); add('lessons1', 'Lessons', { occ: 'first-free' });
    add('dayLaborer', 'Day Laborer');
    add('forest', 'Forest', { t: 'a', acc: { wood: np === 1 ? 2 : 3 } });
    add('clayPit', 'Clay Pit', { t: 'a', acc: { clay: 1 } });
    add('reedBank', 'Reed Bank', { t: 'a', acc: { reed: 1 } });
    add('fishing', 'Fishing', { t: 'a', acc: { food: 1 } });
    if (np === 3) {
      add('grove', 'Grove', { t: 'a', acc: { wood: 2 } }); add('hollow', 'Hollow', { t: 'a', acc: { clay: 1 } });
      add('resMarket3', 'Resource Market'); add('lessons3', 'Lessons', { occ: 2 });
    }
    if (np === 4) {
      add('copse', 'Copse', { t: 'a', acc: { wood: 1 } }); add('grove', 'Grove', { t: 'a', acc: { wood: 2 } });
      add('hollow', 'Hollow', { t: 'a', acc: { clay: 2 } }); add('resMarket4', 'Resource Market');
      add('lessons4', 'Lessons', { occ: 'two-cheap' }); add('travelingPlayers', 'Traveling Players', { t: 'a', acc: { food: 1 } });
    }
    if (np >= 5) {
      add('lessons5a', 'Lessons', { occ: 2, link: 'copse5' }); add('copse5', 'Copse', { t: 'a', acc: { wood: 1 }, link: 'lessons5a' });
      add('lessons5b', 'Lessons', { occ: 'two-cheap', link: 'modestWish' }); add('modestWish', 'Modest Wish for Children', { link: 'lessons5b', minRound: 5 });
      add('houseBuilding', 'House Building', { link: 'travelPl5' }); add('travelPl5', 'Traveling Players', { t: 'a', acc: { food: 1 }, link: 'houseBuilding' });
      add('riverbank', 'Riverbank Forest', { t: 'a', acc: { wood: 1 } }); add('grove5', 'Grove', { t: 'a', acc: { wood: 2 } });
      add('hollow5', 'Hollow', { t: 'a', acc: { clay: 3 } }); add('resMarket5', 'Resource Market'); add('animalMarket', 'Animal Market');
    }
    if (np >= 6) {
      add('farmSupplies', 'Farm Supplies'); add('resTrade', 'Resource Trade'); add('corral', 'Corral'); add('sideJob', 'Side Job'); add('improvement6', 'Improvement');
    }
    return D;
  }
  // round (action space) cards by stage
  const STAGES = [
    [{ id: 'grainUtil', name: 'Grain Utilization' }, { id: 'fencing', name: 'Fencing' }, { id: 'sheepMarket', name: 'Sheep Market', t: 'a', acc: { sheep: 1 } }, { id: 'majorImp', name: 'Major Improvement' }],
    [{ id: 'basicWish', name: 'Basic Wish for Children' }, { id: 'houseRedev', name: 'House Redevelopment' }, { id: 'westQuarry', name: 'Western Quarry', t: 'a', acc: { stone: 1 } }],
    [{ id: 'vegSeeds', name: 'Vegetable Seeds' }, { id: 'pigMarket', name: 'Pig Market', t: 'a', acc: { boar: 1 } }],
    [{ id: 'cattleMarket', name: 'Cattle Market', t: 'a', acc: { cattle: 1 } }, { id: 'eastQuarry', name: 'Eastern Quarry', t: 'a', acc: { stone: 1 } }],
    [{ id: 'urgentWish', name: 'Urgent Wish for Children' }, { id: 'cultivation', name: 'Cultivation' }],
    [{ id: 'farmRedev', name: 'Farm Redevelopment' }]
  ];
  const HARVESTS = [4, 7, 9, 11, 13, 14];

  /* ---------- game creation ---------- */
  function newGame(opts) {
    const np = opts.players.length;
    const s = {
      np, seed: opts.seed | 0 || 12345, round: 0, phase: 'setup', start: 0, turn: 0, over: false,
      players: opts.players.map((o, i) => newPlayer(i, o.name, o.human)), stack: [], pending: null, log: [],
      settings: Object.assign({ notices: true, cards: false }, opts.settings || {}),
      spaces: {}, roundCards: new Array(15).fill(null), roundGoods: {}, supplyMajors: {}, majorPile: {}, result: null
    };
    for (const d of spaceDefs(np)) s.spaces[d.id] = Object.assign({}, d, { occ: [], goods: {}, blocked: false });
    // round cards
    const order = [];
    STAGES.forEach(st => { const a = shuffle(s, st.slice()); a.forEach(c => order.push(c)); });
    order.forEach((c, i) => { s.roundCards[i + 1] = c.id; s.spaces[c.id] = Object.assign({ t: 'p' }, c, { occ: [], goods: {}, blocked: false, round: i + 1, revealed: false }); });
    // majors: 6-player stacks the copies beneath
    const ids = np >= 6 ? Object.keys(MAJORS) : BASE_MAJORS;
    ids.forEach(id => { s.supplyMajors[id] = true; });
    s.players.forEach((p, i) => { p.food = (opts.startFood !== undefined) ? opts.startFood : (np === 1 ? 0 : (i === 0 ? 2 : 3)); });
    s.start = 0;
    if (opts.randomStart !== false) s.start = Math.floor(rnd(s) * np);
    s.players.forEach((p, i) => { p.food = np === 1 ? 0 : (i === s.start ? 2 : 3); });
    s.phase = 'prep';
    return s;
  }

  /* ---------- logging / pending ---------- */
  function log(s, text, pid) { s.log.push({ r: s.round, p: pid, t: text }); if (s.log.length > 600) s.log.shift(); }
  function ask(s, pid, kind, prompt, options, extra) {
    s.pending = Object.assign({ pid, kind, prompt, options }, extra || {});
    return 'wait';
  }
  function notice(s, pid, text) { // informational popup (OK) for human players before automatic effects
    log(s, text, pid);
    if (s.settings.notices && s.players[pid] && s.players[pid].human) { s.pending = { pid, kind: 'notice', prompt: text, options: [{ id: 'ok', label: 'OK' }], notice: true }; return 'wait'; }
    return null;
  }
  const push = (s, f) => { s.stack.push(f); };

  /* ---------- goods ---------- */
  const afford = (p, cost) => { for (const k in cost) if ((p[k] || 0) < cost[k]) return false; return true; };
  const pay = (p, cost) => { for (const k in cost) p[k] -= cost[k]; };
  function gain(s, p, goods) { for (const k in goods) { if (ANI.includes(k)) continue; p[k] += goods[k]; } }
  const totalAnimals = p => p.animals.sheep + p.animals.boar + p.animals.cattle;

  function cooks(p) { // best cooking rates by owned majors
    const r = { veg: 1, sheep: 0, boar: 0, cattle: 0 };
    for (const id of p.majors) { const m = MAJORS[id]; if (m.cook) for (const k in m.cook) r[k] = Math.max(r[k], m.cook[k]); }
    return r;
  }
  function hasCooker(p) { return p.majors.some(id => MAJORS[id].cook); }
  function bakeSlots(p) { // returns {slots:[rate...] sorted desc (limited slots), free: rate of unlimited}
    let slots = [], free = 0;
    for (const id of p.majors) { const m = MAJORS[id]; if (!m.bake) continue; if (m.bake.slots) { for (let i = 0; i < m.bake.slots; i++) slots.push(m.bake.rate); } else free = Math.max(free, m.bake.rate); }
    slots.sort((a, b) => b - a); return { slots, free };
  }
  function bakeFood(p, k) { const { slots, free } = bakeSlots(p); let f = 0; for (let i = 0; i < k; i++) { const r = i < slots.length ? Math.max(slots[i], free) : free; f += r; } return f; }
  const canBake = p => { const b = bakeSlots(p); return b.slots.length > 0 || b.free > 0; };

  /* ---------- legal placements ---------- */
  function freeCell(p, ps, i) { return p.cells[i] === 0 && !p.stable[i] && !cellFenced(p, ps, i); }
  function plowCells(p) {
    const ps = pastures(p), out = [], has = fieldCount(p) > 0;
    for (let i = 0; i < NC; i++) { if (!freeCell(p, ps, i)) continue; if (has && !nbrs(i).some(n => p.cells[n] === 2)) continue; out.push(i); }
    return out;
  }
  function roomCells(p) { const ps = pastures(p), out = []; for (let i = 0; i < NC; i++) if (freeCell(p, ps, i) && nbrs(i).some(n => p.cells[n] === 1)) out.push(i); return out; }
  function stableCells(p) { const out = []; for (let i = 0; i < NC; i++) if (p.cells[i] === 0 && !p.stable[i]) out.push(i); return out; }
  const roomCost = p => { const m = p.house; return { [m]: 5, reed: 2 }; };

  // fence plans: choose a set of cells; build all missing edges around it
  function fencePlans(s, p, maxCost) {
    const ps = pastures(p), res = [];
    const hasPasture = ps.length > 0;
    const pastureOf = {}; ps.forEach((q, qi) => q.cells.forEach(c => pastureOf[c] = qi));
    const cand = []; for (let i = 0; i < NC; i++) if (p.cells[i] === 0) cand.push(i);
    const limit = Math.min(maxCost, p.fencesLeft, p.wood);
    if (limit <= 0) return res;
    const seen = new Set();
    function edgesOf(set) {
      const need = new Set(); const inSet = new Set(set);
      for (const a of set) {
        const E = cellEdges(a), [r, c] = rc(a);
        const side = (edge, inb, nb) => { if (!inb || !inSet.has(nb)) { if (!p.fence[edge]) need.add(edge); } };
        side(E.n, r > 0, a - COLS); side(E.s, r < ROWS - 1, a + COLS); side(E.w, c > 0, a - 1); side(E.e, c < COLS - 1, a + 1);
      }
      return need;
    }
    // enumerate connected subsets via expansion
    function validSet(set) {
      // all cells either all unfenced-free, or all within one existing pasture
      const inP = set.map(c => pastureOf[c]);
      const allIn = inP.every(v => v !== undefined) && inP.every(v => v === inP[0]);
      const noneIn = inP.every(v => v === undefined);
      if (!allIn && !noneIn) return null;
      if (allIn) { const q = ps[inP[0]]; if (set.length === q.cells.length) return null; /* already a pasture */ }
      if (noneIn && hasPasture) { if (!set.some(c => nbrs(c).some(n => pastureOf[n] !== undefined))) return null; }
      return true;
    }
    const grow = (set, frontier) => {
      const key = set.slice().sort((a, b) => a - b).join(',');
      if (seen.has(key)) return; seen.add(key);
      if (validSet(set)) {
        const need = edgesOf(set);
        if (need.size > 0 && need.size <= limit) res.push({ cells: set.slice().sort((a, b) => a - b), edges: [...need], cost: need.size });
      }
      if (seen.size > 20000) return;
      for (const f of frontier) {
        if (set.includes(f)) continue;
        // only extend within same class (free or same pasture)
        const nset = set.concat(f);
        const nf = new Set(frontier); nbrs(f).forEach(n => { if (p.cells[n] === 0 && !nset.includes(n)) nf.add(n); }); nf.delete(f);
        grow(nset, [...nf]);
      }
    };
    for (const c of cand) { const f = nbrs(c).filter(n => p.cells[n] === 0); grow([c], f); }
    return res;
  }
  // after building edges: does the result create only enclosed pastures? (edges listed always bound set => enclosed)
  function applyFence(p, plan) { for (const e of plan.edges) p.fence[e] = 1; p.fencesLeft -= plan.edges.length; p.wood -= plan.edges.length; }

  /* ---------- action usability ---------- */
  const occCostOf = (p, kind) => kind === 'first-free' ? (p.occCount === 0 ? 0 : 1) : kind === 'two-cheap' ? (p.occCount < 2 ? 1 : 2) : kind;
  function foodReach(p) { // food obtainable by conversion at any time
    let f = p.food + p.grain; const c = cooks(p); f += p.veg * c.veg;
    for (const a of ANI) f += p.animals[a] * c[a]; return f;
  }
  const canRenovate = p => { if (p.house === 'stone' || p.flags.renoThisAction) return false; const n = rooms(p); const m = p.house === 'wood' ? 'clay' : 'stone'; return p.reed >= 1 && p[m] >= n; };
  function canFamilyGrow(s, p, urgent) { return p.people < 5 && (urgent || rooms(p) > p.people); }
  function canUse(s, pid, sp) {
    const p = s.players[pid], id = sp.id;
    if (sp.occ.length || sp.blocked) return false;
    if (sp.minRound && s.round < sp.minRound) return false;
    switch (id) {
      case 'farmExpansion': return (afford(p, roomCost(p)) && roomCells(p).length > 0) || (p.wood >= 2 && p.stablesLeft > 0 && stableCells(p).length > 0);
      case 'farmland': return plowCells(p).length > 0;
      case 'lessons1': case 'lessons3': case 'lessons4': case 'lessons5a': case 'lessons5b': return !!(p.hand.occ.length) && foodReach(p) >= occCostOf(p, sp.occ);
      case 'fencing': return p.wood >= 1 && p.fencesLeft > 0 && fencePlans(s, p, 1).length + fencePlans(s, p, 99).length > 0;
      case 'grainUtil': return (p.grain > 0 && sowable(p)) || (p.grain > 0 && canBake(p)) || (sowFields(p).length > 0 && (p.grain > 0 || p.veg > 0));
      case 'majorImp': case 'improvement6': return improvementOptions(s, p, id === 'improvement6' ? s.round >= 5 : true).length > 0;
      case 'basicWish': case 'modestWish': return canFamilyGrow(s, p, false);
      case 'urgentWish': return canFamilyGrow(s, p, true);
      case 'houseRedev': return canRenovate(p);
      case 'farmRedev': return canRenovate(p);
      case 'cultivation': return plowCells(p).length > 0 || (sowFields(p).length > 0 && (p.grain > 0 || p.veg > 0));
      case 'houseBuilding': return afford(p, roomCost(p)) && roomCells(p).length > 0;
      case 'farmSupplies': return (p.food >= 1 && plowCells(p).length > 0) || p.food >= 1;
      case 'resTrade': case 'corral': return id === 'corral' ? corralType(p) !== null : true;
      case 'sideJob': return (p.wood >= 1 && p.stablesLeft > 0 && stableCells(p).length > 0) || (p.grain > 0 && canBake(p));
      default: return true;
    }
  }
  function sowFields(p) { const o = []; for (let i = 0; i < NC; i++) if (p.cells[i] === 2 && !p.fields[i]) o.push(i); return o; }
  const sowable = p => sowFields(p).length > 0;
  function corralType(p) { for (const a of ANI) if (p.animals[a] === 0) return a; return null; }
  function improvementOptions(s, p, allowMajor) {
    const out = [];
    if (allowMajor) {
      const tops = majorTops(s);
      for (const id of tops) { const m = MAJORS[id]; if (afford(p, m.cost)) out.push({ id: 'major:' + id, major: id, label: m.name + ' (' + costStr(m.cost) + ')' }); }
      // upgrade fireplace -> cooking hearth
      for (const f of p.majors.filter(x => MAJORS[x].grp === 'fire')) for (const id of majorTops(s)) if (MAJORS[id].grp === 'hearth') out.push({ id: 'upg:' + f + ':' + id, upgrade: f, major: id, label: 'Return Fireplace → ' + MAJORS[id].name });
    }
    if (s.settings.cards && s.cardHooks) for (const o of s.cardHooks.minorOptions(s, p)) out.push(o);
    return out;
  }
  function majorTops(s) { // top of each pile (only one copy of a card is built at a time; under-cards are covered)
    const out = [];
    for (const id in s.supplyMajors) { if (!s.supplyMajors[id]) continue; const m = MAJORS[id]; if (m.under && s.supplyMajors[m.under]) continue; out.push(id); }
    return out;
  }
  const costStr = c => Object.keys(c).map(k => c[k] + ' ' + k).join(' + ');

  /* ---------- turn / phase driver ---------- */
  function run(s) {
    let guard = 0;
    while (!s.pending && !s.over && guard++ < 100000) {
      if (s.stack.length) { const f = s.stack[s.stack.length - 1]; const r = FR[f.t](s, f); if (r === 'wait') break; continue; }
      if (driver(s) === 'wait') break;
    }
    return s;
  }
  function driver(s) {
    switch (s.phase) {
      case 'prep': return prep(s);
      case 'work': return work(s);
      case 'home': return home(s);
      case 'harvest': push(s, { t: 'harvest', step: 0, pi: 0 }); s.phase = 'afterHarvest'; return;
      case 'afterHarvest': return afterHarvest(s);
    }
  }
  function prep(s) {
    s.round++;
    const r = s.round, cid = s.roundCards[r];
    const sp = s.spaces[cid]; sp.revealed = true;
    log(s, 'Round ' + r + ': ' + sp.name + ' enters play');
    for (const id in s.spaces) { const q = s.spaces[id]; q.occ = []; q.blocked = false; }
    s.players.forEach(p => { p.placed = 0; p.newborn = 0; p.flags.renoThisAction = false; p.homePeople = p.people; });
    // goods on round space
    const rg = s.roundGoods[r] || [];
    for (const g of rg) { const p = s.players[g.pid]; p[g.res] += g.n; log(s, p.name + ' gets ' + g.n + ' ' + g.res + ' from round space ' + r, g.pid); }
    // accumulate
    for (const id in s.spaces) {
      const q = s.spaces[id];
      if (q.t !== 'a') continue; if (q.round && !q.revealed) continue;
      for (const k in q.acc) q.goods[k] = (q.goods[k] || 0) + q.acc[k];
    }
    if (s.cardHooks && s.cardHooks.onPrep) s.cardHooks.onPrep(s);
    s.phase = 'work'; s.turn = s.start; return;
  }
  const peopleLeft = p => p.homePeople - p.placed;
  function work(s) {
    // find next player with people left
    let n = 0;
    while (n < s.np && peopleLeft(s.players[s.turn]) <= 0) { s.turn = (s.turn + 1) % s.np; n++; }
    if (n >= s.np) { s.phase = 'home'; return; }
    const p = s.players[s.turn];
    const opts = [];
    for (const id in s.spaces) { const q = s.spaces[id]; if (q.round && !q.revealed) continue; if (canUse(s, p.id, q)) opts.push({ id: 'place:' + id, space: id, label: q.name }); }
    for (const c of convertOptions(s, p, false)) opts.push(Object.assign({ free: true }, c));
    if (!opts.length) { // cannot do anything: skip turn (people stay)
      log(s, p.name + ' cannot use any action space', p.id); p.placed++; s.turn = (s.turn + 1) % s.np; return;
    }
    s.pending = { pid: p.id, kind: 'place', prompt: p.name + ': place a person', options: opts };
    return 'wait';
  }
  function home(s) {
    log(s, 'People return home');
    for (const id in s.spaces) { s.spaces[id].occ = []; s.spaces[id].blocked = false; }
    if (HARVESTS.includes(s.round)) { s.phase = 'harvest'; } else { s.phase = 'endRound'; }
    if (s.phase === 'endRound') { s.phase = round_end(s); }
  }
  function round_end(s) { return s.round >= 14 ? finish(s) : 'prep'; }
  function afterHarvest(s) { s.phase = s.round >= 14 ? finish(s) : 'prep'; }
  function finish(s) { s.over = true; s.result = score(s); return 'over'; }

  /* ---------- using a space ---------- */
  function place(s, pid, spaceId) {
    const p = s.players[pid], sp = s.spaces[spaceId];
    sp.occ.push(pid); p.placed++;
    if (sp.link) s.spaces[sp.link].blocked = true;
    log(s, p.name + ' places a person on ' + sp.name, pid);
    s.turn = (s.turn + 1) % s.np;          // after finishing frames, next player
    const mt = { t: 'afterAction', pid };   // marker (no-op)
    push(s, { t: 'use', pid, space: spaceId, step: 0 });
  }
  function takeAccum(s, p, sp) {
    const g = sp.goods; sp.goods = {};
    const animals = [];
    for (const k in g) { if (!g[k]) continue; if (ANI.includes(k)) animals.push([k, g[k]]); else { p[k] += g[k]; log(s, p.name + ' takes ' + g[k] + ' ' + k, p.id); } }
    return animals;
  }
  function pushIntake(s, pid, type, n) { if (n > 0) push(s, { t: 'intake', pid, type, n, step: 0 }); }

  /* ---------- frames ---------- */
  const FR = {}, ANS = {};
  FR.use = function (s, f) {
    const p = s.players[f.pid], sp = s.spaces[f.space]; s.stack.pop();
    const id = sp.id;
    const P = (frame) => push(s, Object.assign({ pid: p.id, step: 0 }, frame));
    if (sp.t === 'a') { const an = takeAccum(s, p, sp); if (id === 'riverbank') p.reed++; for (const [k, n] of an) pushIntake(s, p.id, k, n); }
    // note frames are executed LIFO: push in reverse order of execution
    switch (id) {
      case 'farmExpansion': P({ t: 'build', rooms: true, stables: true, built: 0 }); break;
      case 'houseBuilding': P({ t: 'build', rooms: true, stables: false, built: 0 }); break;
      case 'meetingPlace': if (s.settings.cards) P({ t: 'minorOnly' }); s.start = p.id; log(s, p.name + ' becomes starting player', p.id); break;
      case 'grainSeeds': p.grain += 1; log(s, p.name + ' gets 1 grain', p.id); break;
      case 'vegSeeds': p.veg += 1; log(s, p.name + ' gets 1 vegetable', p.id); break;
      case 'farmland': P({ t: 'plow' }); break;
      case 'lessons1': case 'lessons3': case 'lessons4': case 'lessons5a': case 'lessons5b': P({ t: 'lesson', kind: sp.occ }); break;
      case 'dayLaborer': p.food += 2; log(s, p.name + ' gets 2 food', p.id); break;
      case 'resMarket3': P({ t: 'choiceGoods', opts: [{ reed: 1, food: 1 }, { stone: 1, food: 1 }] }); break;
      case 'resMarket4': p.reed++; p.stone++; p.food++; break;
      case 'resMarket5': p.reed++; p.wood++; p.stone++; break;
      case 'fencing': P({ t: 'fence', built: 0 }); break;
      case 'grainUtil': P({ t: 'sowBake' }); break;
      case 'cultivation': P({ t: 'sowOnly' }); P({ t: 'plow', optional: true }); break;
      case 'majorImp': case 'improvement6': P({ t: 'improve', minorOnlyUntil: id === 'improvement6' && s.round < 5 }); break;
      case 'basicWish': case 'modestWish': { if (s.settings.cards && id === 'basicWish') P({ t: 'minorOnly', optional: true }); growFamily(s, p, false); break; }
      case 'urgentWish': growFamily(s, p, true); break;
      case 'houseRedev': P({ t: 'improve', optional: true }); P({ t: 'renovate' }); break;
      case 'farmRedev': P({ t: 'fence', built: 0, optional: true }); P({ t: 'renovate' }); break;
      case 'animalMarket': P({ t: 'animalMarket' }); break;
      case 'farmSupplies': P({ t: 'farmSupplies', did: [] }); break;
      case 'resTrade': P({ t: 'resTrade' }); break;
      case 'corral': { const t = corralType(p); pushIntake(s, p.id, t, 1); break; }
      case 'sideJob': P({ t: 'sideJob', did: [] }); break;
    }
  };

  function growFamily(s, p, urgent) {
    if (!canFamilyGrow(s, p, urgent)) return;
    p.people++; p.placed++; p.homePeople++; // newborn immediately placed beside parent (cannot act this round)
    p.newborn++; log(s, p.name + ' grows the family (' + p.people + ' people)', p.id);
    if (!urgent) { /* room fills only if rooms>people before */ }
  }

  FR.build = function (s, f) {
    const p = s.players[f.pid]; const opts = [];
    if (f.rooms && afford(p, roomCost(p))) for (const c of roomCells(p)) opts.push({ id: 'room:' + c, kind: 'room', cell: c, label: 'Room @' + c });
    if (f.stables && p.wood >= 2 && p.stablesLeft > 0) for (const c of stableCells(p)) opts.push({ id: 'stable:' + c, kind: 'stable', cell: c, label: 'Stable @' + c });
    if (f.built > 0) opts.push({ id: 'done', label: 'Done' });
    if (!opts.length) { s.stack.pop(); return; }
    return ask(s, p.id, 'build', 'Build rooms/stables', opts);
  };
  ANS.build = function (s, f, o) {
    const p = s.players[f.pid];
    if (o.id === 'done') { s.stack.pop(); return; }
    if (o.kind === 'room') { pay(p, roomCost(p)); p.cells[o.cell] = 1; f.built++; log(s, p.name + ' builds a ' + p.house + ' room', p.id); }
    else { p.wood -= 2; p.stable[o.cell] = 1; p.stablesLeft--; f.built++; log(s, p.name + ' builds a stable', p.id); }
  };

  FR.plow = function (s, f) {
    const p = s.players[f.pid], cells = plowCells(p);
    if (!cells.length) { s.stack.pop(); return; }
    const opts = cells.map(c => ({ id: 'cell:' + c, cell: c, label: 'Field @' + c }));
    if (f.optional) opts.push({ id: 'skip', label: 'Do not plow' });
    return ask(s, p.id, 'plow', 'Plow a field', opts);
  };
  ANS.plow = function (s, f, o) { const p = s.players[f.pid]; s.stack.pop(); if (o.id === 'skip') return; p.cells[o.cell] = 2; log(s, p.name + ' plows a field', p.id); };

  FR.lesson = function (s, f) {
    const p = s.players[f.pid], cost = occCostOf(p, f.kind);
    s.stack.pop();
    if (!s.settings.cards) { return; }
    if (s.cardHooks) push(s, { t: 'playOcc', pid: p.id, cost, step: 0 });
  };
  FR.minorOnly = function (s, f) { s.stack.pop(); if (s.cardHooks) push(s, { t: 'playMinor', pid: f.pid, step: 0, optional: true }); };

  FR.choiceGoods = function (s, f) {
    const p = s.players[f.pid];
    return ask(s, p.id, 'choiceGoods', 'Choose goods', f.opts.map((g, i) => ({ id: 'g' + i, goods: g, label: costStr(g) })));
  };
  ANS.choiceGoods = function (s, f, o) { const p = s.players[f.pid]; s.stack.pop(); gain(s, p, o.goods); log(s, p.name + ' takes ' + o.label, p.id); };

  FR.animalMarket = function (s, f) {
    const p = s.players[f.pid]; const opts = [{ id: 'sheep', label: '1 sheep (+1 food)' }, { id: 'boar', label: '1 wild boar' }];
    if (p.food >= 1 || foodReach(p) >= 1) opts.push({ id: 'cattle', label: '1 cattle (pay 1 food)' });
    return ask(s, p.id, 'animalMarket', 'Animal Market', opts);
  };
  ANS.animalMarket = function (s, f, o) {
    const p = s.players[f.pid]; s.stack.pop();
    if (o.id === 'cattle') { push(s, { t: 'intake', pid: p.id, type: 'cattle', n: 1, step: 0 }); push(s, { t: 'payFood', pid: p.id, n: 1 }); }
    else { if (o.id === 'sheep') p.food += 1; pushIntake(s, p.id, o.id, 1); }
  };
  FR.farmSupplies = function (s, f) {
    const p = s.players[f.pid]; const opts = [];
    if (!f.did.includes('plow') && p.food >= 1 && plowCells(p).length) opts.push({ id: 'plow', label: 'Plow 1 field for 1 food' });
    if (!f.did.includes('grain') && p.food >= 1) opts.push({ id: 'grain', label: 'Buy 1 grain for 1 food' });
    if (f.did.length) opts.push({ id: 'done', label: 'Done' });
    if (!opts.length) { s.stack.pop(); return; }
    return ask(s, p.id, 'farmSupplies', 'Farm Supplies', opts);
  };
  ANS.farmSupplies = function (s, f, o) {
    const p = s.players[f.pid];
    if (o.id === 'done') { s.stack.pop(); return; }
    f.did.push(o.id); p.food -= 1;
    if (o.id === 'grain') { p.grain++; } else { push(s, { t: 'plow', pid: p.id }); }
  };
  FR.resTrade = function (s, f) {
    const p = s.players[f.pid]; const opts = [];
    for (const a of ['reed', 'stone']) for (const b of ['wood', 'clay']) opts.push({ id: a + '+' + b, goods: { [a]: 1, [b]: 1, food: 1 }, label: '1 ' + a + ' + 1 ' + b + ' + 1 food' });
    return ask(s, p.id, 'resTrade', 'Resource Trade', opts);
  };
  ANS.resTrade = function (s, f, o) { const p = s.players[f.pid]; s.stack.pop(); gain(s, p, o.goods); };
  FR.sideJob = function (s, f) {
    const p = s.players[f.pid]; const opts = [];
    if (!f.did.includes('stable') && p.wood >= 1 && p.stablesLeft > 0 && stableCells(p).length) opts.push({ id: 'stable', label: 'Build 1 stable for 1 wood' });
    if (!f.did.includes('bake') && p.grain > 0 && canBake(p)) opts.push({ id: 'bake', label: 'Bake bread' });
    if (f.did.length) opts.push({ id: 'done', label: 'Done' });
    if (!opts.length) { s.stack.pop(); return; }
    return ask(s, p.id, 'sideJob', 'Side Job', opts);
  };
  ANS.sideJob = function (s, f, o) {
    const p = s.players[f.pid];
    if (o.id === 'done') { s.stack.pop(); return; }
    f.did.push(o.id);
    if (o.id === 'stable') push(s, { t: 'stable1', pid: p.id }); else push(s, { t: 'bake', pid: p.id });
  };
  FR.stable1 = function (s, f) {
    const p = s.players[f.pid]; const cells = stableCells(p);
    return ask(s, p.id, 'stable1', 'Place the stable (1 wood)', cells.map(c => ({ id: 'cell:' + c, cell: c, label: 'Stable @' + c })));
  };
  ANS.stable1 = function (s, f, o) { const p = s.players[f.pid]; s.stack.pop(); p.wood -= 1; p.stable[o.cell] = 1; p.stablesLeft--; };

  /* fences */
  FR.fence = function (s, f) {
    const p = s.players[f.pid];
    const plans = fencePlans(s, p, 99);
    const opts = plans.map((pl, i) => ({ id: 'plan:' + i, plan: pl, label: 'Fence ' + pl.cells.join('-') + ' (' + pl.cost + ' wood)' }));
    if (f.built > 0 || f.optional) opts.push({ id: 'done', label: f.built ? 'Done' : 'Do not build fences' });
    if (!plans.length) { s.stack.pop(); return; }
    return ask(s, p.id, 'fence', 'Build fences', opts);
  };
  ANS.fence = function (s, f, o) {
    const p = s.players[f.pid];
    if (o.id === 'done') { s.stack.pop(); return; }
    applyFence(p, o.plan); f.built += o.plan.cost; log(s, p.name + ' builds ' + o.plan.cost + ' fences', p.id);
    // animals stay valid (capacity only grows or subdivisions are rearranged by the owner)
    ensureAnimals(s, p);
  };

  /* sow / bake */
  FR.sowBake = function (s, f) {
    const p = s.players[f.pid]; s.stack.pop();
    push(s, { t: 'bake', pid: p.id, optional: true }); push(s, { t: 'sow', pid: p.id, optional: true });
  };
  FR.sowOnly = function (s, f) { s.stack.pop(); push(s, { t: 'sow', pid: f.pid, optional: true }); };
  FR.sow = function (s, f) {
    const p = s.players[f.pid]; const fl = sowFields(p), opts = [];
    if (fl.length) {
      if (p.grain > 0) opts.push({ id: 'grain', label: 'Sow grain' });
      if (p.veg > 0) opts.push({ id: 'veg', label: 'Sow vegetable' });
    }
    if (!opts.length) { s.stack.pop(); return; }
    // choose crop then the field (fields are interchangeable except card fields): pick one field automatically = lowest index
    opts.push({ id: 'done', label: 'Done sowing' });
    return ask(s, p.id, 'sow', 'Sow', opts);
  };
  ANS.sow = function (s, f, o) {
    const p = s.players[f.pid];
    if (o.id === 'done') { s.stack.pop(); return; }
    const fl = sowFields(p)[0];
    if (o.id === 'grain') { p.grain--; p.fields[fl] = { crop: 'grain', n: 3 }; } else { p.veg--; p.fields[fl] = { crop: 'veg', n: 2 }; }
    log(s, p.name + ' sows ' + o.id, p.id);
  };
  FR.bake = function (s, f) {
    const p = s.players[f.pid];
    if (!canBake(p) || p.grain < 1) { s.stack.pop(); return; }
    const opts = [];
    for (let k = 1; k <= p.grain; k++) opts.push({ id: 'k' + k, k, label: 'Bake ' + k + ' grain → ' + bakeFood(p, k) + ' food' });
    opts.push({ id: 'none', label: 'Do not bake' });
    return ask(s, p.id, 'bake', 'Bake Bread', opts);
  };
  ANS.bake = function (s, f, o) { const p = s.players[f.pid]; s.stack.pop(); if (o.id === 'none') return; const food = bakeFood(p, o.k); p.grain -= o.k; p.food += food; log(s, p.name + ' bakes ' + o.k + ' grain into ' + food + ' food', p.id); };

  /* improvements */
  FR.improve = function (s, f) {
    const p = s.players[f.pid]; s.stack.pop();
    if (f.minorOnlyUntil) { if (s.cardHooks) push(s, { t: 'playMinor', pid: p.id, step: 0, optional: false }); return; }
    const opts = improvementOptions(s, p, true);
    if (!opts.length) return;
    push(s, { t: 'improveChoose', pid: p.id, optional: f.optional || false });
  };
  FR.improveChoose = function (s, f) {
    const p = s.players[f.pid]; const opts = improvementOptions(s, p, true);
    if (!opts.length) { s.stack.pop(); return; }
    if (f.optional) opts.push({ id: 'none', label: 'Do not build' });
    return ask(s, p.id, 'improve', 'Major or minor improvement', opts);
  };
  ANS.improveChoose = function (s, f, o) {
    const p = s.players[f.pid]; s.stack.pop();
    if (o.id === 'none') return;
    if (o.minor) { s.cardHooks.applyMinor(s, p, o); return; }
    buildMajor(s, p, o.major, o.upgrade);
  };
  function buildMajor(s, p, id, upgrade) {
    const m = MAJORS[id];
    if (upgrade) { p.majors.splice(p.majors.indexOf(upgrade), 1); s.supplyMajors[upgrade] = true; /* returned to board (to the top of its pile) */ }
    else pay(p, m.cost);
    s.supplyMajors[id] = false; p.majors.push(id);
    log(s, p.name + ' builds ' + m.name, p.id);
    if (m.well) { let n = 0; for (let r = s.round + 1; r <= 14 && n < 5; r++) { if (s.roundCards[r] && s.spaces[s.roundCards[r]].revealed) continue; (s.roundGoods[r] = s.roundGoods[r] || []).push({ pid: p.id, res: 'food', n: 1 }); n++; } }
    if (m.bakeNow && p.grain > 0) push(s, { t: 'bake', pid: p.id, optional: true });
  }
  FR.renovate = function (s, f) {
    const p = s.players[f.pid]; s.stack.pop();
    if (!canRenovate(p)) return;
    const n = rooms(p), m = p.house === 'wood' ? 'clay' : 'stone';
    p.reed -= 1; p[m] -= n; p.house = m; p.flags.renoThisAction = true; log(s, p.name + ' renovates to a ' + m + ' house', p.id);
  };

  /* animal intake */
  FR.intake = function (s, f) {
    const p = s.players[f.pid];
    if (f.step === 0) { p.animals[f.type] += f.n; f.step = 1; }
    if (canHold(s, p, p.animals)) { s.stack.pop(); return; }
    const opts = []; const c = cooks(p);
    for (const a of ANI) if (p.animals[a] > 0) {
      if (c[a] > 0) opts.push({ id: 'cook:' + a, act: 'cook', animal: a, label: 'Cook 1 ' + a + ' (+' + c[a] + ' food)' });
      opts.push({ id: 'release:' + a, act: 'release', animal: a, label: 'Release 1 ' + a });
    }
    return ask(s, p.id, 'overflow', 'Not enough room for your animals', opts);
  };
  ANS.intake = function (s, f, o) { const p = s.players[f.pid]; p.animals[o.animal]--; if (o.act === 'cook') p.food += cooks(p)[o.animal]; };
  function ensureAnimals(s, p) { /* fencing never reduces capacity */ }

  /* pay food by conversion if needed */
  FR.payFood = function (s, f) {
    const p = s.players[f.pid];
    if (p.food >= f.n) { p.food -= f.n; s.stack.pop(); return; }
    const opts = convertOptions(s, p, false);
    if (!opts.length) { p.food = 0; s.stack.pop(); return; }
    return ask(s, p.id, 'convert', 'Convert goods to food', opts);
  };
  ANS.payFood = function (s, f, o) { applyConvert(s, s.players[f.pid], o); };
  FR.playOcc = function (s, f) { return s.cardHooks.playOcc(s, f); };
  FR.playMinor = function (s, f) { return s.cardHooks.playMinor(s, f); };
  ANS.playOcc = function (s, f, o) { return s.cardHooks.ansOcc(s, f, o); };
  ANS.playMinor = function (s, f, o) { return s.cardHooks.ansMinor(s, f, o); };

  /* ---------- conversions (anytime food) ---------- */
  function convertOptions(s, p, harvest) {
    const out = [], c = cooks(p);
    if (p.grain > 0) out.push({ id: 'cv:grain', cv: 'grain', label: 'Grain → 1 food' });
    if (p.veg > 0) out.push({ id: 'cv:veg', cv: 'veg', label: 'Vegetable → ' + c.veg + ' food' });
    for (const a of ANI) if (p.animals[a] > 0 && c[a] > 0) out.push({ id: 'cv:' + a, cv: a, label: '1 ' + a + ' → ' + c[a] + ' food' });
    if (harvest) for (const id of p.majors) { const m = MAJORS[id]; if (m.craft && !p.usedHarvestCraft[id] && p[m.craft.res] > 0) out.push({ id: 'cv:craft:' + id, cv: 'craft', major: id, label: '1 ' + m.craft.res + ' → ' + m.craft.food + ' food (' + m.name + ')' }); }
    if (s.cardHooks && s.cardHooks.convertOptions) for (const o of s.cardHooks.convertOptions(s, p, harvest)) out.push(o);
    return out;
  }
  function applyConvert(s, p, o) {
    const c = cooks(p);
    if (o.cv === 'grain') { p.grain--; p.food += 1; }
    else if (o.cv === 'veg') { p.veg--; p.food += c.veg; }
    else if (ANI.includes(o.cv)) { p.animals[o.cv]--; p.food += c[o.cv]; }
    else if (o.cv === 'craft') { const m = MAJORS[o.major]; p[m.craft.res]--; p.food += m.craft.food; p.usedHarvestCraft[o.major] = true; }
    else if (s.cardHooks && s.cardHooks.applyConvert) s.cardHooks.applyConvert(s, p, o);
  }

  /* ---------- harvest ---------- */
  FR.harvest = function (s, f) {
    if (f.step === 0) {
      // field phase
      for (const p of s.players) {
        let n = 0;
        for (const k in p.fields) { const fd = p.fields[k]; if (fd.n > 0) { fd.n--; p[fd.crop]++; n++; if (fd.n === 0) delete p.fields[k]; } }
        if (n) log(s, p.name + ' harvests ' + n + ' crops', p.id);
        p.usedHarvestCraft = {};
      }
      if (s.cardHooks && s.cardHooks.onFieldPhase) s.cardHooks.onFieldPhase(s);
      f.step = 1; f.pi = 0; return;
    }
    if (f.step === 1) { // feeding, in turn order starting with the starting player
      if (f.pi >= s.np) { f.step = 2; return; }
      const p = s.players[(s.start + f.pi) % s.np];
      const adult = s.np === 1 ? 3 : 2, need = (p.people - p.newborn) * adult + p.newborn * 1;
      f.pi++; f.cur = p.id; f.need = need; push(s, { t: 'feed', pid: p.id, need }); return;
    }
    if (f.step === 2) {
      for (const p of s.players) breed(s, p);
      s.stack.pop(); return;
    }
  };
  FR.feed = function (s, f) {
    const p = s.players[f.pid];
    if (p.food >= f.need) { p.food -= f.need; log(s, p.name + ' feeds the family (' + f.need + ' food)', p.id); s.stack.pop(); return; }
    const opts = convertOptions(s, p, true);
    const miss = f.need - p.food;
    opts.push({ id: 'beg', label: 'Take ' + miss + ' begging marker(s) (−3 pts each)', beg: true });
    // a player may only beg when out of options? No: begging is voluntary at any point per rules? (rule: if you do not have enough food you must beg) -> only when no conversion left
    const real = opts.filter(o => !o.beg);
    if (real.length) return ask(s, p.id, 'feed', 'Feed your family: need ' + f.need + ', have ' + p.food, opts.concat([]), { need: f.need });
    p.begging += miss; p.food = 0; log(s, p.name + ' begs for ' + miss + ' food', p.id); s.stack.pop();
  };
  ANS.feed = function (s, f, o) {
    const p = s.players[f.pid];
    if (o.beg) { const miss = f.need - p.food; p.begging += miss; p.food = 0; log(s, p.name + ' begs for ' + miss + ' food', p.id); s.stack.pop(); return; }
    applyConvert(s, p, o);
  };
  function breed(s, p) {
    for (const a of ANI) {
      if (p.animals[a] >= 2) {
        const t = Object.assign({}, p.animals); t[a]++;
        if (canHold(s, p, t)) { p.animals[a]++; log(s, p.name + ' breeds ' + a, p.id); }
      }
    }
  }

  /* ---------- scoring ---------- */
  const T = (v, tab) => { let r = tab[0]; for (const [th, pts] of tab) if (v >= th) r = [th, pts]; return r[1]; };
  function scorePlayer(s, p) {
    const ps = pastures(p); const nf = fieldCount(p);
    let grain = p.grain, veg = p.veg; for (const k in p.fields) { if (p.fields[k].crop === 'grain') grain += p.fields[k].n; else veg += p.fields[k].n; }
    const an = p.animals; const R = {};
    R.fields = nf <= 1 ? -1 : nf === 2 ? 1 : nf === 3 ? 2 : nf === 4 ? 3 : 4;
    R.pastures = ps.length === 0 ? -1 : Math.min(4, ps.length);
    R.grain = grain === 0 ? -1 : grain >= 8 ? 4 : grain >= 6 ? 3 : grain >= 4 ? 2 : 1;
    R.veg = veg === 0 ? -1 : Math.min(4, veg);
    R.sheep = an.sheep === 0 ? -1 : an.sheep >= 8 ? 4 : an.sheep >= 6 ? 3 : an.sheep >= 4 ? 2 : 1;
    R.boar = an.boar === 0 ? -1 : an.boar >= 7 ? 4 : an.boar >= 5 ? 3 : an.boar >= 3 ? 2 : 1;
    R.cattle = an.cattle === 0 ? -1 : an.cattle >= 6 ? 4 : an.cattle >= 4 ? 3 : an.cattle >= 2 ? 2 : 1;
    let unused = 0; for (let i = 0; i < NC; i++) if (p.cells[i] === 0 && !p.stable[i] && !cellFenced(p, ps, i)) unused++;
    R.unused = -unused;
    let fs = 0; for (let i = 0; i < NC; i++) if (p.stable[i] && cellFenced(p, ps, i)) fs++;
    R.fencedStables = Math.min(4, fs);
    const nr = rooms(p); R.rooms = p.house === 'clay' ? nr : p.house === 'stone' ? 2 * nr : 0;
    R.people = 3 * p.people;
    let cp = 0, bonus = p.bonus;
    for (const id of p.majors) {
      const m = MAJORS[id]; cp += m.pts;
      if (m.bonus) { const v = p[m.bonus.res], t = m.bonus.t; bonus += v >= t[2] ? 3 : v >= t[1] ? 2 : v >= t[0] ? 1 : 0; }
    }
    if (s.cardHooks && s.cardHooks.score) { const c = s.cardHooks.score(s, p); cp += c.pts; bonus += c.bonus; }
    R.cards = cp; R.bonus = bonus; R.begging = -3 * p.begging;
    R.total = Object.values(R).reduce((a, b) => a + b, 0);
    R.tiebreak = p.wood + p.clay + p.reed + p.stone;
    return R;
  }
  function score(s) {
    const rows = s.players.map(p => scorePlayer(s, p));
    let best = null; const order = s.players.map((p, i) => i).sort((a, b) => rows[b].total - rows[a].total || rows[b].tiebreak - rows[a].tiebreak);
    return { rows, order, winners: order.filter(i => rows[i].total === rows[order[0]].total && rows[i].tiebreak === rows[order[0]].tiebreak) };
  }

  /* ---------- answering ---------- */
  function choose(s, i) {
    const pend = s.pending; if (!pend) return s;
    const o = pend.options[i]; s.pending = null;
    if (pend.kind === 'notice') { return run(s); }
    if (pend.kind === 'place') {
      if (o.free) { applyConvert(s, s.players[pend.pid], o); log(s, s.players[pend.pid].name + ': ' + o.label, pend.pid); }
      else place(s, pend.pid, o.space);
      return run(s);
    }
    const f = s.stack[s.stack.length - 1];
    if (pend.kind === 'convert' && f.t === 'payFood') { ANS.payFood(s, f, o); return run(s); }
    if (pend.kind === 'overflow') { if (o.act) ANS.intake(s, f, o); else applyConvert(s, s.players[pend.pid], o); return run(s); }
    ANS[f.t](s, f, o);
    return run(s);
  }

  const api = { newGame, run, choose, score, scorePlayer, pastures, containers, assign, canHold, convertOptions, applyConvert, fencePlans, plowCells, roomCells, stableCells, rooms, fieldCount, MAJORS, BASE_MAJORS, STAGES, HARVESTS, spaceDefs, ANI, RES, NC, ROWS, COLS, rc, idx, nbrs, cooks, bakeFood, canBake, costStr, clone: x => JSON.parse(JSON.stringify(x)), cellEdges };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Agricola = api;
})(typeof self !== 'undefined' ? self : this);
