'use strict';
/* Effects of the occupations (texts in cards_occ_data.js). Cards that need engine features not built yet are listed in Cards.TODO. */
(function (root) {
  const C = (typeof require !== 'undefined') ? require('./cards.js') : root.AgricolaCards;
  const A = C.A, { def, give, sched, nextRounds, roundsLeft, AUTO, ASK, YN, isAcc, st } = C;
  const { push, pushIntake, rooms, ANI } = A;
  const own = (p, d) => d.pid === p.id;
  const oth = (p, d) => d.pid !== p.id;
  const woodSp = (s, sp) => isAcc(s, sp, 'wood');
  const FARMER = ['lessons5a', 'copse5', 'lessons5b', 'modestWish', 'houseBuilding', 'travelPl5'];
  const TP = ['travelingPlayers', 'travelPl5'];
  const EXT = ['copse5', 'travelPl5', 'riverbank', 'grove5', 'hollow5'];
  const WOODALL = s => Object.keys(s.spaces).filter(k => woodSp(s, k));
  const occupied = (s, ids) => ids.filter(k => s.spaces[k] && s.spaces[k].occ.length);
  const BR = ['wood', 'clay', 'reed', 'stone'];
  const brOptions = (p) => BR.map(r => ({ id: r, label: '1 ' + r }));
  const TODO = [];

  /* generic "each time you use <space>, you get <goods>" */
  function useBonus(id, test, goods, text) {
    def(id, { on: { useSpace: (s, p, d) => { if (own(p, d) && test(s, d.space, p)) AUTO(s, p, id + ': ' + text, id, 'go'); } }, fx: { go: (s, p) => give(s, p, goods) } });
  }
  const isSp = (...ids) => (s, sp) => ids.includes(sp);
  /* once-condition triggers: check at play and after each event listed */
  function onceWhen(id, cond, effect, text, evs) {
    const check = (s, p) => { const t = st(p, id); if (!t.done && cond(s, p)) { t.done = true; AUTO(s, p, id + ': ' + text, id, 'go'); } };
    const on = {}; (evs || ['renovated']).forEach(e => { on[e] = (s, p, d) => { if (d.pid === undefined || own(p, d)) check(s, p); }; });
    def(id, { onPlay: check, on, fx: { go: effect } });
  }

  onceWhen('B107', (s, p) => p.house === 'stone', (s, p) => sched(s, p, 'food', 3, nextRounds(s, 14)), 'you place 3 food on each remaining round space.');
  onceWhen('A120', (s, p) => p.house !== 'wood', (s, p) => sched(s, p, 'clay', 2, nextRounds(s, 5)), 'you place 2 clay on each of the next 5 round spaces.');
  def('A087', { mod: { directStone: () => true } });
  def('B114', { on: { roundStart: (s, p) => { if (rooms(p) >= 3 && p.people === 2) ASK(s, p, 'B114', 'Childless: you get 1 food and 1 crop of your choice', [{ id: 'grain', label: '1 grain' }, { id: 'veg', label: '1 vegetable' }], 'go'); } }, fx: { go: (s, p, d, o) => { p.food++; A.credit(p, o.id, 1); } } });
  def('A125', { onPlay: (s, p) => { if (p.house === 'clay' && rooms(p) === 2) AUTO(s, p, 'Priest: you get 3 clay, 2 reed and 2 stone.', 'A125', 'go'); }, fx: { go: (s, p) => give(s, p, { clay: 3, reed: 2, stone: 2 }) } });
  def('A086', { onPlay: (s, p) => ASK(s, p, 'A086', 'Animal Tamer: you get', [{ id: 'wood', label: '1 wood' }, { id: 'grain', label: '1 grain' }], 'go'),
    fx: { go: (s, p, d, o) => A.credit(p, o.id, 1) }, containers: (s, p) => { const out = []; for (let i = 1; i < rooms(p); i++) out.push({ kind: 'house', cap: 1, any: true, cells: [] }); return out; } });
  def('A088', { mod: { fenceFree: (s, p, v) => v + 3 } });
  def('A090', { on: { roundStart: (s, p) => { if (p.house === 'stone' && p.food >= 1 && A.plowCells(p).length) YN(s, p, 'A090', 'Plow Driver: pay 1 food to plow 1 field?', 'Pay 1 food, plow 1 field', 'go'); } }, fx: { go: (s, p, d, o) => { if (o.id !== 'yes') return; p.food--; push(s, { t: 'plow', pid: p.id }); } } });
  def('A092', { on: { familyGrew: (s, p, d) => { if (own(p, d) && p.food >= 1) YN(s, p, 'A092', 'Adoptive Parents: pay 1 food so the offspring can take an action this round?', 'Pay 1 food', 'go'); } }, fx: { go: (s, p, d, o) => { if (o.id !== 'yes') return; p.food--; p.placed--; p.newborn--; } } });
  def('A098', { score: (s, p) => { const ps = A.pastures(p); let n = 0; for (let i = 0; i < A.NC; i++) if (p.stable[i] && !A.cellFenced(p, ps, i)) n++; return { bonus: n }; } });
  def('A102', { /* Grocer */
    onPlay: (s, p) => { C.st(p, 'A102').pile = ['wood', 'grain', 'reed', 'stone', 'veg', 'clay', 'reed', 'veg']; },
    convert: (s, p, h, t) => (t.pile && t.pile.length && p.food >= 1 ? [{ id: 'cv:A102', cv: 'card', label: 'Grocer: buy 1 ' + t.pile[0] + ' for 1 food' }] : []),
    applyConvert: (s, p, o, t) => { p.food--; A.credit(p, t.pile.shift(), 1); }
  });
  def('A108', { on: { useSpace: (s, p, d) => { if (own(p, d) && woodSp(s, d.space) && p.wood >= 1) YN(s, p, 'A108', 'Mushroom Collector: exchange 1 wood (placed on the space) for 2 food?', '1 wood → 2 food', 'go', { space: d.space }); } },
    fx: { go: (s, p, d, o) => { if (o.id !== 'yes' || p.wood < 1) return; p.wood--; s.spaces[d.space].goods.wood = (s.spaces[d.space].goods.wood || 0) + 1; p.food += 2; } } });
  def('A110', { on: { buildDone: (s, p, d) => { if (own(p, d) && d.rooms >= 1 && d.house === 'clay') AUTO(s, p, 'Roughcaster: you get 3 food.', 'A110', 'go'); },
    renovated: (s, p, d) => { if (own(p, d) && p.house === 'stone' && s.cur && s.cur.pid === p.id) AUTO(s, p, 'Roughcaster: you get 3 food.', 'A110', 'go'); } }, fx: { go: (s, p) => { p.food += 3; } } });
  def('A111', { on: { buildDone: (s, p, d) => { if (own(p, d) && d.rooms >= 1) YN(s, p, 'A111', 'Wall Builder: place 1 food on each of the next 4 round spaces?', 'Place the food', 'go'); } }, fx: { go: (s, p, d, o) => { if (o.id === 'yes') { p.food -= 0; sched(s, p, 'food', 1, nextRounds(s, 4)); } } } });
  def('A112', { onPlay: (s, p) => AUTO(s, p, 'Scythe Worker: you get 1 grain.', 'A112', 'go'), fx: { go: (s, p) => A.credit(p, 'grain', 1) }, mod: { harvestGrain: (s, p, v) => v + 1 } });
  def('A114', { on: { useSpace: (s, p, d) => { if (own(p, d) && d.space === 'dayLaborer') { if (s.round >= 6) ASK(s, p, 'A114', 'Seasonal Worker: you get 1 additional', [{ id: 'grain', label: '1 grain' }, { id: 'veg', label: '1 vegetable' }], 'go'); else AUTO(s, p, 'Seasonal Worker: you get 1 additional grain.', 'A114', 'g1'); } } },
    fx: { go: (s, p, d, o) => A.credit(p, o.id, 1), g1: (s, p) => A.credit(p, 'grain', 1) } });
  def('A116', { on: { useSpace: (s, p, d) => { if (own(p, d) && woodSp(s, d.space)) AUTO(s, p, 'Wood Cutter: you get 1 additional wood.', 'A116', 'go'); } }, fx: { go: (s, p) => A.credit(p, 'wood', 1) } });
  def('A119', { on: { useSpace: (s, p, d) => { if (own(p, d) && ['farmland', 'grainSeeds', 'grainUtil', 'cultivation'].includes(d.space)) AUTO(s, p, 'Firewood Collector: at the end of this turn you get 1 wood.', 'A119', 'go'); } }, fx: { go: (s, p) => A.credit(p, 'wood', 1) } });
  def('A123', { mod: { costAlts: (s, p, list) => { const out = list.slice(); for (const v of list) for (const r of ['clay', 'stone']) if ((v[r] || 0) >= 2) { const w = Object.assign({}, v); w[r] -= 2; w.wood = (w.wood || 0) + 1; out.push(w); } return out; } } });
  def('A133', { score: (s, p) => { const n = p.majors.length + p.minors.length; return { bonus: n >= 10 ? 9 : n >= 9 ? 7 : n >= 8 ? 5 : n >= 7 ? 4 : n >= 6 ? 3 : n >= 5 ? 2 : 0 }; } });
  def('A138', { on: { useSpace: (s, p, d) => { if (own(p, d) && d.space === 'fishing' && p.wood >= 1) YN(s, p, 'A138', 'Harpooner: pay 1 wood to get ' + p.people + ' food and 1 reed?', 'Pay 1 wood', 'go'); } }, fx: { go: (s, p, d, o) => { if (o.id !== 'yes') return; p.wood--; p.food += p.people; A.credit(p, 'reed', 1); } } });
  def('A143', { mod: { impCost: (s, p, v) => { if (v.stone > 0) v.stone--; return v; }, roomCost: (s, p, v) => { if (v.stone > 0) v.stone--; return v; }, renoCost: (s, p, v) => { if (v.stone > 0) v.stone--; return v; } } });
  useBonus('A155', (s, sp) => TP.includes(sp), { wood: 1, grain: 1 }, 'you get an additional 1 wood and 1 grain.');
  def('A165', { onPlay: (s, p) => pushIntake(s, p.id, 'boar', 1),
    on: { returnHome: (s, p) => { if (s.round === 12 && p.animals.boar >= 2) { const t = Object.assign({}, p.animals); t.boar++; if (A.canHold(s, p, t)) AUTO(s, p, 'Pig Breeder: your wild boar breed.', 'A165', 'go'); } } }, fx: { go: (s, p) => { const t = Object.assign({}, p.animals); t.boar++; if (A.canHold(s, p, t)) p.animals.boar++; } } });
  def('B087', { on: { useSpace: (s, p, d) => { if (own(p, d) && d.space === 'dayLaborer') ASK(s, p, 'B087', 'Cottager: you can also', [{ id: 'room', label: 'Build exactly 1 room' }, { id: 'reno', label: 'Renovate your house' }, { id: 'no', label: 'Neither' }], 'go'); } },
    fx: { go: (s, p, d, o) => { if (o.id === 'room') push(s, { t: 'build', pid: p.id, rooms: true, stables: false, built: 0, max: 1 }); else if (o.id === 'reno') push(s, { t: 'renovate', pid: p.id }); } } });
  def('B089', { onPlay: (s, p) => AUTO(s, p, 'Groom: you get 1 wood.', 'B089', 'go'), fx: { go: (s, p) => A.credit(p, 'wood', 1), st: (s, p, d, o) => { if (o.id === 'yes') push(s, { t: 'stable1', pid: p.id }); } },
    on: { roundStart: (s, p) => { if (p.house === 'stone' && p.wood >= 1 && p.stablesLeft > 0 && A.stableCells(p).length) YN(s, p, 'B089', 'Groom: build 1 stable for 1 wood?', 'Build a stable (1 wood)', 'st'); } } });
  def('B091', { on: { useSpace: (s, p, d) => { if (own(p, d) && d.space === 'dayLaborer' && A.plowCells(p).length) YN(s, p, 'B091', 'Assistant Tiller: plow 1 field?', 'Plow 1 field', 'go'); } }, fx: { go: (s, p, d, o) => { if (o.id === 'yes') push(s, { t: 'plow', pid: p.id }); } } });
  def('B095', { mod: { impCost: (s, p, v, d) => { if (d.major && v.stone > 0) { const extra = Math.max(0, rooms(p) - 2); v.stone = Math.max(0, v.stone - extra); } return v; } } });
  def('B097', { on: { roundStart: (s, p) => { if (p.house === 'stone') ASK(s, p, 'B097', 'Scholar: at the start of the round you can play', [{ id: 'occ', label: 'An occupation (1 food)' }, { id: 'min', label: 'A minor improvement (pay its cost)' }, { id: 'no', label: 'Nothing' }], 'go'); } },
    fx: { go: (s, p, d, o) => { if (o.id === 'occ') push(s, { t: 'playOcc', pid: p.id, cost: 1, step: 0, optional: true }); else if (o.id === 'min') push(s, { t: 'playMinor', pid: p.id, step: 0, optional: true }); } } });
  def('B098', { score: (s, p) => { // 1 punto por cada pasto con >=1 animal y capacidad libre >=3; el jugador elige dónde alojar los animales: se toma la mejor distribución legal
    const cs = A.containers(s, p), base = { sheep: p.animals.sheep || 0, boar: p.animals.boar || 0, cattle: p.animals.cattle || 0 };
    const pidx = cs.map((c, i) => c.kind === 'pasture' && !c.only && c.cap >= 4 ? i : -1).filter(i => i >= 0); let best = 0;
    const fallback = A.assign(s, p, base); if (!fallback) return { bonus: 0 };
    for (const c of fallback) if (c && c.kind === 'pasture' && c.n >= 1 && c.cap - c.n >= 3) best++;
    function dfs(k, chosen, need) {
      if (chosen.length > best) { const rest = cs.filter((c, i) => !chosen.some(x => x.i === i)); if (A.assign(s, p, need, rest)) best = chosen.length; }
      for (let j = k; j < pidx.length; j++) { const i = pidx[j], cap = cs[i].cap; for (const t of ['sheep', 'boar', 'cattle']) for (let n = 1; n <= cap - 3 && n <= need[t]; n++) { const nn = Object.assign({}, need); nn[t] -= n; dfs(j + 1, chosen.concat([{ i, t, n }]), nn); } }
    }
    dfs(0, [], base); return { bonus: best };
  } });
  def('B099', { score: (s, p) => ({ bonus: p.occs.length - 1 - p.occs.indexOf('B099') }) });
  def('B102', { onPlay: (s, p) => { const g = [null, { grain: 2 }, { clay: 3 }, { reed: 2 }, { sheep: 2 }][s.np]; if (g) AUTO(s, p, 'Consultant: you get ' + C.goodsStr(g) + '.', 'B102', 'go', { g }); }, fx: { go: (s, p, d) => give(s, p, d.g) } });
  def('B104', { convert: (s, p) => p.animals.sheep > 0 ? [{ id: 'cv:B104:boar', cv: 'card', to: 'boar', label: 'Sheep Walker: 1 sheep → 1 wild boar' }, { id: 'cv:B104:veg', cv: 'card', to: 'veg', label: 'Sheep Walker: 1 sheep → 1 vegetable' }, { id: 'cv:B104:stone', cv: 'card', to: 'stone', label: 'Sheep Walker: 1 sheep → 1 stone' }] : [],
    applyConvert: (s, p, o) => { p.animals.sheep--; if (o.to === 'boar') pushIntake(s, p.id, 'boar', 1); /* the new boar must fit: otherwise cook/release (overflow) */ else A.credit(p, o.to, 1); } });
  def('B108', { on: { useSpace: (s, p, d) => { if (own(p, d) && woodSp(s, d.space)) AUTO(s, p, 'Oven Firing Boy: you get an additional "Bake Bread" action.', 'B108', 'go'); } }, fx: { go: (s, p) => push(s, { t: 'bake', pid: p.id, optional: true }) } });
  def('B109', { on: { beforeOcc: (s, p, d) => { if (own(p, d) && d.occ !== 'B109' && p.occs.length > 0 && p.wood >= 1) YN(s, p, 'B109', 'Paper Maker: pay 1 wood to get ' + p.occs.length + ' food?', 'Pay 1 wood', 'go'); } }, fx: { go: (s, p, d, o) => { if (o.id === 'yes') { p.wood--; p.food += p.occs.length; } } } });
  def('B118', { on: { roundStart: (s, p) => { if (rooms(p) === 2) AUTO(s, p, 'Small-Scale Farmer: you get 1 wood.', 'B118', 'go'); } }, fx: { go: (s, p) => A.credit(p, 'wood', 1) } });
  def('B121', { on: { useSpace: (s, p, d) => { if (own(p, d) && (['forest', 'reedBank'].includes(d.space) || (s.np >= 3 && d.space === 'clayPit'))) AUTO(s, p, 'Geologist: you get 1 clay.', 'B121', 'go'); } }, fx: { go: (s, p) => A.credit(p, 'clay', 1) } });
  def('B123', { onPlay: (s, p) => { if (p.food >= 1) YN(s, p, 'B123', 'Roof Ballaster: pay 1 food to get ' + rooms(p) + ' stone?', 'Pay 1 food', 'go'); }, fx: { go: (s, p, d, o) => { if (o.id === 'yes') { p.food--; A.credit(p, 'stone', rooms(p)); } } } });
  def('B126', { mod: { roomCost: (s, p, v) => { const m = p.house; return { [m]: Math.min(3, v[m] || 3), reed: Math.min(2, v.reed == null ? 2 : v.reed) }; } } });
  def('B136', { onPlay: (s, p) => { const n = roundsLeft(s), w = n >= 9 ? 4 : n >= 6 ? 3 : n >= 3 ? 2 : n >= 1 ? 1 : 0; if (w) AUTO(s, p, 'House Steward: you get ' + w + ' wood.', 'B136', 'go', { w }); }, fx: { go: (s, p, d) => A.credit(p, 'wood', d.w) },
    score: (s, p) => { const mx = Math.max(...s.players.map(q => rooms(q))); return { bonus: rooms(p) === mx ? 3 : 0 }; } });
  useBonus('B142', isSp('grainSeeds'), { veg: 1 }, 'you also get 1 vegetable.');
  def('B145', { mod: { costAlts: (s, p, list) => { const out = list.slice(); for (const v of list) if ((v.reed || 0) >= 1) { const w = Object.assign({}, v); w.reed = 0; w.wood = (w.wood || 0) + 1; out.push(w); } return out; } } });
  def('B156', { on: { useSpace: (s, p, d) => { if (own(p, d) && /^resMarket/.test(d.space)) ASK(s, p, 'B156', 'Storehouse Keeper: you also get', [{ id: 'clay', label: '1 clay' }, { id: 'grain', label: '1 grain' }], 'go'); } }, fx: { go: (s, p, d, o) => A.credit(p, o.id, 1) } });
  def('B163', { /* Pastor */
    onPlay: (s, p) => C.pastorCheck(s, p), on: { buildDone: (s, p) => C.pastorCheck(s, p), roundStart: (s, p) => C.pastorCheck(s, p), renovated: (s, p) => C.pastorCheck(s, p) },
    fx: { go: (s, p) => give(s, p, { wood: 3, clay: 2, reed: 1, stone: 1 }) } });
  C.pastorCheck = (s, p) => { const t = st(p, 'B163'); if (t.done) return; if (rooms(p) !== 2) return; if (s.players.some(q => q.id !== p.id && rooms(q) === 2)) return; t.done = true; AUTO(s, p, 'Pastor: you are the only player with a 2-room house: you get 3 wood, 2 clay, 1 reed and 1 stone.', 'B163', 'go'); };
  def('B164', { onPlay: (s, p) => sched(s, p, 'sheep', 1, [s.round + 2, s.round + 5, s.round + 8, s.round + 10]) });
  def('B166', { on: { useSpace: (s, p, d) => { if (own(p, d) && d.space === 'grainSeeds' && p.food >= 1) YN(s, p, 'B166', 'Cattle Feeder: buy 1 cattle for 1 food?', 'Pay 1 food → 1 cattle', 'go'); } }, fx: { go: (s, p, d, o) => { if (o.id === 'yes') { p.food--; pushIntake(s, p.id, 'cattle', 1); } } } });
  def('A147', { on: { useSpace: (s, p, d) => { const m = { sheepMarket: 'sheep', pigMarket: 'boar', cattleMarket: 'cattle' }[d.space]; if (own(p, d) && m && p.food >= 1) YN(s, p, 'A147', 'Animal Dealer: buy 1 additional ' + m + ' for 1 food?', 'Pay 1 food', 'go', { m }); } }, fx: { go: (s, p, d, o) => { if (o.id === 'yes') { p.food--; pushIntake(s, p.id, d.m, 1); } } } });
  def('A160', { on: { useSpace: (s, p, d) => { if (oth(p, d) && TP.includes(d.space)) AUTO(s, p, 'Lutenist: you get 1 food and 1 wood.', 'A160', 'go'); } }, fx: { go: (s, p) => { p.food++; A.credit(p, 'wood', 1); if (p.food >= 2) YN(s, p, 'A160', 'Lutenist: buy exactly 1 vegetable for 2 food?', 'Pay 2 food', 'bv'); }, bv: (s, p, d, o) => { if (o.id === 'yes') { p.food -= 2; A.credit(p, 'veg', 1); } } } });
  def('A169', { mod: { extraRoom: (s, p, v) => { let n = 0; for (const id of p.majors) { const c = A.MAJORS[id].cost; n += (c.wood || 0) + (c.clay || 0) + (c.reed || 0) + (c.stone || 0); } return n >= 9 ? v + 1 : v; } } });
  def('A171', { mod: { sidekick: () => true } });
  def('A170', { convert: (s, p) => (p.fencesLeft > 0 && p.wood >= 1 && A.fencePlans(s, p, 99, false, s.cardHooks.mod(s, p, 'fenceFree', 0, {})).length > 0 ? [{ id: 'cv:A170', cv: 'card', label: 'Hayward: build fences (without a person)' }] : []), applyConvert: (s, p) => push(s, { t: 'fence', pid: p.id, built: 0, optional: true }) });
  def('A172', { on: { workEnd: (s, p) => { if (s.spaces.fishing.occ.length && occupied(s, TP).length) ASK(s, p, 'A172', 'Boat Painter: you get', [{ id: 'grain', label: '1 grain' }, { id: 'food', label: '2 food' }], 'go'); } }, fx: { go: (s, p, d, o) => { if (o.id === 'grain') A.credit(p, 'grain', 1); else p.food += 2; } } });
  def('A173', { on: { roundStart: (s, p) => { const t = st(p, 'A173'); const sp = s.spaces.hollow || s.spaces.hollow5; if (!t.used && sp && (sp.goods.clay || 0) > 0) YN(s, p, 'A173', 'Clay Thief: turn this card face down to take all ' + sp.goods.clay + ' clay from the Hollow?', 'Take the clay', 'go'); } }, fx: { go: (s, p, d, o) => { if (o.id !== 'yes') return; const sp = s.spaces.hollow || s.spaces.hollow5; st(p, 'A173').used = true; A.credit(p, 'clay', sp.goods.clay || 0); sp.goods.clay = 0; } } });
  def('A174', { on: { beforePlace: (s, p, d) => { if (own(p, d) && FARMER.includes(d.space) && p.food >= 1) YN(s, p, 'A174', 'Master Hora: buy 1 vegetable for 1 food before placing?', 'Pay 1 food → 1 vegetable', 'go'); } }, fx: { go: (s, p, d, o) => { if (o.id === 'yes') { p.food--; A.credit(p, 'veg', 1); } } } });
  def('A175', { on: { useSpace: (s, p, d) => { if (own(p, d) && isAcc(s, d.space, 'clay') && /hollow/.test(d.space)) { const n = s.lastTaken.clay || 0; if (n >= 6) AUTO(s, p, 'Hollow Gardener: you also get 1 vegetable.', 'A175', 'v'); else if (n >= 3) AUTO(s, p, 'Hollow Gardener: you also get 1 grain.', 'A175', 'g'); } } }, fx: { v: (s, p) => A.credit(p, 'veg', 1), g: (s, p) => A.credit(p, 'grain', 1) } });
  def('A176', { onPlay: (s, p) => { const others = s.players.filter(q => q.id !== p.id).reduce((a, q) => a + q.wood, 0); if (p.occs.length >= 2 && p.wood > others && p.wood < 15) AUTO(s, p, 'Wheelmaker: you get wood until you have 15.', 'A176', 'go'); }, fx: { go: (s, p) => { if (p.wood < 15) A.credit(p, 'wood', 15 - p.wood); } } });
  def('A177', { onPlay: (s, p) => { const t = st(p, 'A177'); t.piles = {}; for (const id of FARMER) if (s.spaces[id]) t.piles[id] = { stone: 1, food: 1 }; },
    on: { useSpace: (s, p, d, t) => { if (own(p, d) && t.piles && t.piles[d.space]) { const g = t.piles[d.space]; delete t.piles[d.space]; AUTO(s, p, 'Middleman: you get 1 stone and 1 food.', 'A177', 'go', { g }); } } }, fx: { go: (s, p, d) => give(s, p, d.g) } });
  def('A178', { on: { buildDone: (s, p, d) => { if (oth(p, d) && d.rooms > 0) AUTO(s, p, "Carpenter's Boy: you get " + d.rooms + ' wood.', 'A178', 'go', { n: d.rooms }); } }, fx: { go: (s, p, d) => A.credit(p, 'wood', d.n) } });
  def('A179', { on: { useSpace: (s, p, d) => { if (own(p, d) && ['westQuarry', 'eastQuarry'].includes(d.space)) AUTO(s, p, 'Mountain Shepherd: you get 1 sheep.', 'A179', 'go'); } }, fx: { go: (s, p) => pushIntake(s, p.id, 'sheep', 1) } });
  def('A180', { on: { animalMarket: (s, p, d) => { if (own(p, d) && p.food >= 1) YN(s, p, 'A180', 'Animal Brander: pay 1 food to use the same option twice?', 'Pay 1 food', 'go', { opt: d.opt }); } }, fx: { go: (s, p, d, o) => { if (o.id !== 'yes') return; p.food--; if (d.opt === 'cattle') { push(s, { t: 'intake', pid: p.id, type: 'cattle', n: 1, step: 0 }); push(s, { t: 'payFood', pid: p.id, n: 1 }); } else { if (d.opt === 'sheep') p.food += 1; pushIntake(s, p.id, d.opt, 1); } } } });
  def('B169', { /* Livestock Sustainer */
    on: { improvementBuilt: (s, p, d) => { if (oth(p, d) && d.major) { const t = st(p, 'B169'); t.cap = Math.min(8, (t.cap || 0) + 1); } } },
    containers: (s, p, t) => { const out = []; for (let i = 0; i < (t.cap || 0); i++) out.push({ kind: 'card', cap: 1, any: true, cells: [] }); return out; } });
  def('B170', { on: { roundStart: (s, p) => { const id = s.roundCards[s.round]; if (['pigMarket', 'cattleMarket'].includes(id)) YN(s, p, 'B170', 'Corral Builder: fence exactly 1 farmyard space without paying wood?', 'Fence 1 space for free', 'go'); } }, fx: { go: (s, p, d, o) => { if (o.id === 'yes') push(s, { t: 'fence', pid: p.id, built: 0, free: true, one: true }); } } });
  def('B171', { cspace: { name: 'Greenhouse Builder', who: 'owner',
    can: (s, p) => ['fencing', 'houseRedev', 'vegSeeds'].some(id => s.spaces[id] && (!s.spaces[id].round || s.spaces[id].revealed)),
    use: (s, p) => ASK(s, p, 'B171', 'Greenhouse Builder: choose an action', ['fencing', 'houseRedev', 'vegSeeds'].filter(id => s.spaces[id] && (!s.spaces[id].round || s.spaces[id].revealed)).map(id => ({ id, label: s.spaces[id].name })), 'go') },
    fx: { go: (s, p, d, o) => push(s, { t: 'use', pid: p.id, space: o.id, step: 0, virtual: true }) } });
  def('B172', { on: { roundStart: (s, p) => { if (s.np < 3) return; const n = s.players.filter(q => q.animals.cattle >= 1).length; const f = n >= 5 ? 3 : n === 4 ? 2 : n === 3 ? 1 : 0; if (f) AUTO(s, p, 'Cattle Caregiver: ' + n + ' players have cattle, you get ' + f + ' food.', 'B172', 'go', { f }); } }, fx: { go: (s, p, d) => { p.food += d.f; } } });
  /* "place food on this card, once turn face down to get it" pattern */
  function pile(id, ev, test, text) {
    def(id, { on: { [ev]: (s, p, d, t) => { if (!t.used && test(s, p, d)) { t.food = (t.food || 0) + 1; } } },
      convert: (s, p, h, t) => (!t.used && t.food ? [{ id: 'cv:' + id, cv: 'card', food: true, label: text + ': turn face down to get ' + t.food + ' food' }] : []),
      applyConvert: (s, p, o, t) => { t.used = true; p.food += t.food; t.food = 0; } });
  }
  pile('B173', 'useSpace', (s, p, d) => own(p, d) && FARMER.includes(d.space), 'Sweeper');
  pile('C172', 'plowed', (s, p, d) => oth(p, d), 'Field Counter');
  pile('D173', 'improvementBuilt', (s, p, d) => !!d.major, 'Town Clerk');
  useBonus('B174', isSp('riverbank'), { veg: 1 }, 'you also get 1 vegetable.');
  def('B175', { on: { fieldPhase: (s, p) => { const n = s.players.filter(q => q.id !== p.id).reduce((a, q) => a + (q.flags.hgf || 0), 0); const g = n >= 6 ? { veg: 1 } : n >= 4 ? { grain: 1 } : n >= 3 ? { food: 1 } : null; if (g) AUTO(s, p, 'Field Overseer: the others harvested ' + n + ' grain, you get ' + C.goodsStr(g) + '.', 'B175', 'go', { g }); } }, fx: { go: (s, p, d) => give(s, p, d.g) } });
  def('B176', { on: { useSpace: (s, p, d) => { if (oth(p, d) && d.space === 'meetingPlace') AUTO(s, p, 'Village Idiot: you get 1 wood and 1 food.', 'B176', 'go'); } }, fx: { go: (s, p) => { A.credit(p, 'wood', 1); p.food++; } } });
  def('B177', { on: { plowed: (s, p, d) => { if (own(p, d)) AUTO(s, p, 'Stone Clawer: you also get 1 stone.', 'B177', 'go'); } }, fx: { go: (s, p) => A.credit(p, 'stone', 1) } });
  def('B179', { on: { returnHome: (s, p) => { if (occupied(s, WOODALL(s)).length >= 3 && p.wood >= 1) YN(s, p, 'B179', 'Wild Boar Hunter: pay 1 wood to get 1 wild boar?', 'Pay 1 wood', 'go'); } }, fx: { go: (s, p, d, o) => { if (o.id === 'yes') { p.wood--; pushIntake(s, p.id, 'boar', 1); } } } });
  def('B180', { on: { useSpace: (s, p, d) => { const n = s.lastTaken && s.lastTaken.food; if (own(p, d) && isAcc(s, d.space, 'food') && (n === 1 || n === 2 || n === 3)) { const a = n === 3 ? 'sheep' : n === 2 ? 'boar' : 'cattle'; AUTO(s, p, 'Game Teaser: you also get 1 ' + a + '.', 'B180', 'go', { a }); } } }, fx: { go: (s, p, d) => pushIntake(s, p.id, d.a, 1) } });
  def('C169', { on: { useSpace: (s, p, d) => { const res = isAcc(s, d.space, 'clay') ? 'clay' : isAcc(s, d.space, 'stone') ? 'stone' : null; if (own(p, d) && res && ((res === 'clay' && p.house === 'wood') || (res === 'stone' && p.house === 'clay')) && p[res] >= rooms(p)) YN(s, p, 'C169', 'Fast Mason: renovate to ' + res + ' without paying reed?', 'Renovate (no reed)', 'go'); } },
    fx: { go: (s, p, d, o) => { if (o.id !== 'yes') return; p.flags.freeReed = true; push(s, { t: 'cardAuto', pid: p.id, text: '', card: 'C169', fx: 'clr', data: {}, shown: true }); push(s, { t: 'renovate', pid: p.id }); }, clr: (s, p) => { p.flags.freeReed = false; } },
    mod: { renoCost: (s, p, v) => { if (p.flags.freeReed) v.reed = 0; return v; } } });
  def('C170', { onPlay: (s, p) => { if (A.pastures(p).length === 0) YN(s, p, 'C170', 'Amateur Fencer: fence exactly 1 space without paying wood?', 'Fence 1 space for free', 'go'); }, fx: { go: (s, p, d, o) => { if (o.id === 'yes') push(s, { t: 'fence', pid: p.id, built: 0, free: true, one: true }); } } });
  def('C171', { on: { returnHome: (s, p) => { if (p.food >= 1) ASK(s, p, 'C171', 'Young Artist: pay 1 food to', [{ id: 'min', label: 'Take a "Minor Improvement" action' }, { id: 'draw', label: 'Draw 2 new minor improvements' }, { id: 'no', label: 'Do nothing' }], 'go'); } },
    fx: { go: (s, p, d, o) => { if (o.id === 'no') return; p.food--; if (o.id === 'min') push(s, { t: 'playMinor', pid: p.id, step: 0, optional: true }); else for (let i = 0; i < 2 && s.cardDeck.minor.length; i++) p.hand.minor.push(s.cardDeck.minor.shift()); } } });
  def('C173', { on: { useSpace: (s, p, d) => { if (d.space === 'houseBuilding') { const sp = s.spaces.travelPl5; const n = sp && sp.goods.food || 0; if (n) AUTO(s, p, 'Top-Outer: you get ' + n + ' food from Traveling Players.', 'C173', 'go'); } } }, fx: { go: (s, p) => { const sp = s.spaces.travelPl5; p.food += sp.goods.food || 0; sp.goods.food = 0; } } });
  def('C174', { on: { workEnd: (s, p) => { const n = ['westQuarry', 'eastQuarry'].filter(id => s.spaces[id] && s.spaces[id].revealed !== false && (s.spaces[id].goods.stone || 0) > 0 && (!s.spaces[id].round || s.spaces[id].revealed)).length; if (n >= 2) AUTO(s, p, 'Stone Custodian: both Quarries have stone left, you get 1 vegetable.', 'C174', 'v'); else if (n === 1) AUTO(s, p, 'Stone Custodian: a Quarry has stone left, you get 1 grain.', 'C174', 'g'); } }, fx: { v: (s, p) => A.credit(p, 'veg', 1), g: (s, p) => A.credit(p, 'grain', 1) } });
  def('C175', { on: { useSpace: (s, p, d) => { if (own(p, d) && /^lessons/.test(d.space)) { const n = Object.keys(s.spaces).filter(k => /^lessons/.test(k) && s.spaces[k].occ.length).length; const g = ['', 'food', 'grain', 'veg'][Math.min(n, 3)]; if (g && n <= 3) AUTO(s, p, 'Village Teacher: you get 1 ' + g + '.', 'C175', 'go', { g }); } } }, fx: { go: (s, p, d) => A.credit(p, d.g, 1) } });
  useBonus('C176', isSp('farmland', 'cultivation', 'farmSupplies'), { clay: 2 }, 'you also get 2 clay.');
  def('C177', { on: { useSpace: (s, p, d) => { if (own(p, d) && EXT.includes(d.space) && s.spaces[d.space].t === 'a' && p.food >= 1) YN(s, p, 'C177', 'Mountain Hiker: buy 1 stone for 1 food?', 'Pay 1 food → 1 stone', 'go'); } }, fx: { go: (s, p, d, o) => { if (o.id === 'yes') { p.food--; A.credit(p, 'stone', 1); } } } });
  def('C178', { on: { harvestStart: (s, p) => ASK(s, p, 'C178', 'On-Site Reverend: you get 1 building resource of your choice', brOptions(p), 'go') }, fx: { go: (s, p, d, o) => A.credit(p, o.id, 1) } });
  def('C179', { on: { fenced: (s, p, d) => { if (own(p, d) && d.newCells && d.newCells.length) AUTO(s, p, 'Bovine Pioneer: you get 1 cattle.', 'C179', 'go'); } }, fx: { go: (s, p) => pushIntake(s, p.id, 'cattle', 1) } });
  def('C180', { on: { useSpace: (s, p, d) => { if (own(p, d) && woodSp(s, d.space)) { const n = occupied(s, WOODALL(s)).length; const a = { 2: 'sheep', 3: 'boar', 4: 'cattle' }[n]; if (a && p.food >= 1) YN(s, p, 'C180', 'Trapper: buy 1 ' + a + ' for 1 food?', 'Pay 1 food', 'go', { a }); } } }, fx: { go: (s, p, d, o) => { if (o.id === 'yes') { p.food--; pushIntake(s, p.id, d.a, 1); } } } });
  def('D169', { on: { useSpace: (s, p, d) => { if (oth(p, d) && woodSp(s, d.space) && (s.lastTaken.wood || 0) >= 4 && p.food >= 1 && A.plowCells(p).length) YN(s, p, 'D169', 'Plowsmith: pay 1 food to plow 1 field?', 'Pay 1 food', 'go'); } }, fx: { go: (s, p, d, o) => { if (o.id === 'yes') { p.food--; push(s, { t: 'plow', pid: p.id }); } } } });
  def('D170', { cspace: { name: 'Fold Builder', who: 'all',
    can: (s, p, o) => p.id === o.id || p.food >= 1,
    use: (s, p, o) => { if (p.id !== o.id) { p.food--; o.food++; } pushIntake(s, p.id, 'sheep', 1); push(s, { t: 'fence', pid: p.id, built: 0, optional: true }); } } });
  def('D171', { on: { foodPaidLessons: (s, p, d) => { if (oth(p, d) && d.n > 0) AUTO(s, p, 'Senior Teacher: you get 1 food.', 'D171', 'go'); } }, fx: { go: (s, p) => { p.food++; } } });
  def('D172', { convert: (s, p) => (p.reed >= 1 ? [{ id: 'cv:D172', cv: 'card', food: true, label: 'Putcher Maker: 1 reed → 2 food' }] : []), applyConvert: (s, p) => { p.reed--; p.food += 2; } });
  def('D174', { on: { useSpace: (s, p, d) => { if (own(p, d) && d.space === 'clayPit' && p.food >= 1) YN(s, p, 'D174', 'Loess Gardener: buy 1 vegetable for 1 food?', 'Pay 1 food', 'go'); } }, fx: { go: (s, p, d, o) => { if (o.id === 'yes') { p.food--; A.credit(p, 'veg', 1); } } } });
  def('D175', { on: { renovated: (s, p, d) => { if (s.cur && ['houseRedev', 'farmRedev'].includes(s.cur.space) && s.cur.pid === d.pid && A.sowFields(p).length > 0 && (p.grain > 0 || p.veg > 0)) YN(s, p, 'D175', 'Countryman: sow crops in exactly 1 field?', 'Sow 1 field', 'go'); } }, fx: { go: (s, p, d, o) => { if (o.id === 'yes') push(s, { t: 'sow', pid: p.id, optional: true, max: 1 }); } } });
  def('D176', { on: { roundStart: (s, p, d, t) => { t.n = 0; }, useSpace: (s, p, d, t) => { if (own(p, d) && woodSp(s, d.space)) { t.n = (t.n || 0) + 1; if (t.n <= 2) AUTO(s, p, 'Woodshacker: you also get ' + t.n + ' clay.', 'D176', 'go', { n: t.n }); } } }, fx: { go: (s, p, d) => A.credit(p, 'clay', d.n) } });
  def('D177', { onPlay: (s, p) => { if (p.food >= 1) YN(s, p, 'D177', 'Graduate: pay 1 food to get 2 stone and 2 reed?', 'Pay 1 food', 'go'); }, fx: { go: (s, p, d, o) => { if (o.id === 'yes') { p.food--; give(s, p, { stone: 2, reed: 2 }); } } } });
  def('D178', { cspace: { name: 'Substitute Teacher', who: 'owner',
    can: (s) => { const l = Object.keys(s.spaces).filter(k => /^lessons/.test(k)); return l.length >= 3 && l.every(k => s.spaces[k].occ.length); },
    use: (s, p) => ASK(s, p, 'D178', 'Substitute Teacher: you get', [{ id: 'wood', label: '1 wood' }, { id: 'clay', label: '1 clay' }, { id: 'reed', label: '1 reed' }, { id: 'stone', label: '1 stone' }, { id: 'crops', label: '1 grain and 1 vegetable' }], 'go') },
    fx: { go: (s, p, d, o) => { if (o.id === 'crops') { A.credit(p, 'grain', 1); A.credit(p, 'veg', 1); } else A.credit(p, o.id, 1); } } });
  def('D179', { cspace: { name: 'Bullcatcher', who: 'owner',
    can: (s) => [3, 6].every(r => { const id = s.roundCards[r]; return id && s.spaces[id].revealed && s.spaces[id].occ.length; }),
    use: (s, p) => { pushIntake(s, p.id, 'cattle', 1); p.food += 2; } } });
  def('B178', { on: { useSpace: (s, p, d) => { if (oth(p, d) && /^resMarket/.test(d.space) && p.homePeople - p.placed > 0) YN(s, p, 'B178', 'Tag-Along: place a person on the Resource Market too?', 'Place a person', 'go', { space: d.space }); } }, fx: { go: (s, p, d, o) => { if (o.id !== 'yes') return; s.spaces[d.space].occ.push(p.id); p.placed++; push(s, { t: 'use', pid: p.id, space: d.space, step: 0 }); } } });
  def('D180', { on: { useSpace: (s, p, d) => { const n = Object.values(s.lastTaken || {}).reduce((a, b) => a + b, 0); const res = Object.keys(s.lastTaken || {})[0]; if (own(p, d) && s.spaces[d.space].t === 'a' && [2, 4, 6].includes(n) && res && !A.ANI.includes(res)) { const k = n / 2; YN(s, p, 'D180', 'Part-Time Worker: leave ' + k + ' ' + res + ' on the space to get 1 ' + ['sheep', 'boar', 'cattle'][k - 1] + '?', 'Leave ' + k + ' ' + res, 'go', { space: d.space, res, k }); } } },
    fx: { go: (s, p, d, o) => { if (o.id !== 'yes') return; p[d.res] -= d.k; s.spaces[d.space].goods[d.res] = (s.spaces[d.space].goods[d.res] || 0) + d.k; pushIntake(s, p.id, ['sheep', 'boar', 'cattle'][d.k - 1], 1); } } });
  C.TODO = TODO;
})(typeof self !== 'undefined' ? self : this);
