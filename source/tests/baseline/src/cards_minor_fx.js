'use strict';
/* Effects of the minor improvements (see cards_minor_data.js for texts). Registered into AgricolaCards. */
(function (root) {
  const C = (typeof require !== 'undefined') ? require('./cards.js') : root.AgricolaCards;
  C.aboveFishing2 = null;
  const A = C.A, { def, give, sched, nextRounds, roundsLeft, AUTO, ASK, YN, isAcc } = C;
  const { push, pushIntake, rooms, ANI } = A;
  const own = (p, d) => d.pid === p.id;
  const woodSp = (s, sp) => isAcc(s, sp, 'wood');
  const HARVESTS = A.HARVESTS;
  const sheepN = p => p.animals.sheep;
  const buildRes = p => p.wood + p.clay + p.reed + p.stone;

  def('B010', { /* Caravan */ mod: { extraRoom: (s, p, v) => v + 1 } });
  def('B036', { /* Bottles: cost handled by perPerson */ });
  def('A002', { /* Shifting Cultivation */ onPlay: (s, p) => push(s, { t: 'plow', pid: p.id }) });
  def('A005', { onPlay: (s, p) => { const n = Math.floor(p.clay / 2); if (n) AUTO(s, p, 'Clay Embankment: you get ' + n + ' clay.', 'A005', 'go', { n }); }, fx: { go: (s, p, d) => A.credit(p, 'clay', d.n) } });
  def('A009', { onPlay: (s, p) => pushIntake(s, p.id, 'cattle', 1) });
  def('A012', { mod: { pastureBonus: (s, p, v) => v + 2 } });
  def('A016', { onPlay: (s, p) => AUTO(s, p, 'Rammed Clay: you get 1 clay.', 'A016', 'go'), fx: { go: (s, p) => A.credit(p, 'clay', 1) }, mod: { fenceClay: () => true } });
  def('A019', { /* Handplow */ onPlay: (s, p) => { const r = s.round + 5; if (r <= 14) C.sched(s, p, 'plow', 1, [r]); } });
  def('A024', { /* Threshing Board */
    on: { useSpace: (s, p, d) => { if (own(p, d) && (d.space === 'farmland' || d.space === 'cultivation')) AUTO(s, p, 'Threshing Board: you get an additional "Bake Bread" action.', 'A024', 'go') } },
    fx: { go: (s, p) => push(s, { t: 'bake', pid: p.id, optional: true }) }
  });
  def('A026', { /* Sleeping Corner: Wish for Children spaces usable if occupied by exactly one other player's person */
    mod: { shareWish: () => true } });
  def('A032', { score: (s, p) => { const n = A.pastures(p).reduce((a, q) => a + q.cells.length, 0); return { bonus: n >= 10 ? 4 : n >= 8 ? 3 : n >= 7 ? 2 : n >= 6 ? 1 : 0 }; } });
  def('A033', { onPlay: (s, p) => { const n = roundsLeft(s); AUTO(s, p, 'Big Country: ' + n + ' bonus points and ' + 2 * n + ' food.', 'A033', 'go', { n }); }, fx: { go: (s, p, d) => { p.bonus += d.n; p.food += 2 * d.n; } } });
  def('A038', { score: (s, p) => ({ bonus: p.house === 'wood' ? 3 : p.house === 'clay' ? 2 : 0 }) });
  def('A044', { onPlay: (s, p) => sched(s, p, 'food', 1, nextRounds(s, 3)) });
  def('A050', { /* Milk Jug: whoever uses the Cattle Market, the owner gets 3 food and every other player 1 food */
    on: { useSpace: (s, p, d) => { if (d.space !== 'cattleMarket') return; AUTO(s, p, 'Milk Jug: the Cattle Market was used, so you get 3 food and each other player gets 1 food.', 'A050', 'go', { user: d.pid }); } },
    fx: { go: (s, p, d) => { p.food += 3; for (const q of s.players) if (q.id !== p.id) q.food += 1; } }
  });
  def('A053', { /* Claypipe */
    on: { returnHome: (s, p) => { if ((p.flags.bgain || 0) >= 7) AUTO(s, p, 'Claypipe: you gained ' + p.flags.bgain + ' building resources, so you get 2 food.', 'A053', 'go'); } },
    fx: { go: (s, p) => { p.food += 2; } }
  });
  def('A055', { on: { improvementBuilt: (s, p, d) => { if (own(p, d)) AUTO(s, p, 'Junk Room: you get 1 food.', 'A055', 'go'); } }, fx: { go: (s, p) => { p.food += 1; } } });
  def('A056', { /* Basket */
    on: { useSpace: (s, p, d) => { if (own(p, d) && woodSp(s, d.space) && p.wood >= 2) YN(s, p, 'A056', 'Basket: exchange 2 wood (placed on the space) for 3 food?', '2 wood → 3 food', 'ex', { space: d.space }); } },
    fx: { ex: (s, p, d, o) => { if (o.id !== 'yes' || p.wood < 2) return; p.wood -= 2; s.spaces[d.space].goods.wood = (s.spaces[d.space].goods.wood || 0) + 2; p.food += 3; } }
  });
  def('A063', { /* Dutch Windmill */
    on: { baked: (s, p, d) => { if (own(p, d) && HARVESTS.includes(s.round - 1) && s.phase === 'work') AUTO(s, p, 'Dutch Windmill: you get 3 additional food.', 'A063', 'go'); } },
    fx: { go: (s, p) => { p.food += 3; } }
  });
  def('A067', { on: { useSpace: (s, p, d) => { if (own(p, d) && d.space === 'grainSeeds') AUTO(s, p, 'Corn Scoop: you get 1 additional grain.', 'A067', 'go'); } }, fx: { go: (s, p) => A.credit(p, 'grain', 1) } });
  def('A069', { onPlay: (s, p) => sched(s, p, 'veg', 1, [s.round + 4, s.round + 7, s.round + 9]) });
  def('A071', { /* Clearing Spade: move 1 crop from a planted field with >=2 crops to an empty field */
    convert: (s, p) => {
      const out = []; const empties = []; for (let i = 0; i < A.NC; i++) if (p.cells[i] === 2 && !p.fields[i]) empties.push(i);
      if (!empties.length) return out;
      for (const k in p.fields) if (p.fields[k].n >= 2) for (const e of empties) out.push({ id: 'cv:A071:' + k + ':' + e, cv: 'card', from: +k, to: e, label: 'Clearing Spade: move 1 ' + p.fields[k].crop + ' from field @' + k + ' to empty field @' + e });
      return out;
    },
    applyConvert: (s, p, o) => { const f = p.fields[o.from]; f.n--; p.fields[o.to] = { crop: f.crop, n: 1 }; }
  });
  def('A075', { mod: { impCost: (s, p, v) => { if (v.wood > 0) v.wood--; return v; } } });
  def('A078', { on: { useSpace: (s, p, d) => { if (own(p, d) && d.space === 'fishing') AUTO(s, p, 'Canoe: you get an additional 1 food and 1 reed.', 'A078', 'go'); } }, fx: { go: (s, p) => { p.food++; A.credit(p, 'reed', 1); } } });
  def('A080', { on: { useSpace: (s, p, d) => { if (own(p, d) && isAcc(s, d.space, 'stone')) AUTO(s, p, 'Stone Tongs: you get 1 additional stone.', 'A080', 'go'); } }, fx: { go: (s, p) => A.credit(p, 'stone', 1) } });
  def('A083', { /* Shepherd's Crook */
    on: { fenced: (s, p, d) => { if (!own(p, d)) return; const n = d.newPastures.filter(q => q.cells.length >= 4).length; if (n) AUTO(s, p, "Shepherd's Crook: you get " + 2 * n + ' sheep.', 'A083', 'go', { n }); } },
    fx: { go: (s, p, d) => pushIntake(s, p.id, 'sheep', 2 * d.n) }
  });
  def('B002', { onPlay: (s, p) => push(s, { t: 'fence', pid: p.id, built: 0, free: true, one: true, optional: false }) });
  def('B008', { onPlay: (s, p) => AUTO(s, p, 'Market Stall: you get 1 vegetable.', 'B008', 'go'), fx: { go: (s, p) => A.credit(p, 'veg', 1) } });
  def('B013', { mod: { roomCost: (s, p, v) => (p.house === 'wood' ? { wood: 2, reed: 2 } : v) } });
  def('B016', { /* Mining Hammer */
    onPlay: (s, p) => AUTO(s, p, 'Mining Hammer: you get 1 food.', 'B016', 'go'),
    on: { renovated: (s, p, d) => { if (own(p, d) && p.stablesLeft > 0 && A.stableCells(p).length) YN(s, p, 'B016', 'Mining Hammer: build 1 stable without paying wood?', 'Build a free stable', 'st'); } },
    fx: { go: (s, p) => { p.food++; }, st: (s, p, d, o) => { if (o.id === 'yes') push(s, { t: 'stableFree', pid: p.id }); } }
  });
  def('B019', { /* Moldboard Plow */
    onPlay: (s, p) => { C.st(p, 'B019').n = 2; },
    on: { useSpace: (s, p, d) => { const t = C.st(p, 'B019'); if (own(p, d) && d.space === 'farmland' && t.n > 0) YN(s, p, 'B019', 'Moldboard Plow: plow 1 additional field (' + t.n + ' uses left)?', 'Plow 1 more field', 'pl'); } },
    fx: { pl: (s, p, d, o) => { if (o.id !== 'yes') return; C.st(p, 'B019').n--; push(s, { t: 'plow', pid: p.id }); } }
  });
  def('B024', { /* Lasso */ mod: { lasso: () => true } });
  def('B025', { /* Bread Paddle */
    onPlay: (s, p) => AUTO(s, p, 'Bread Paddle: you get 1 food.', 'B025', 'go'),
    on: { occPlayed: (s, p, d) => { if (own(p, d)) AUTO(s, p, 'Bread Paddle: you get an additional "Bake Bread" action.', 'B025', 'bk'); } },
    fx: { go: (s, p) => { p.food++; }, bk: (s, p) => push(s, { t: 'bake', pid: p.id, optional: true }) }
  });
  def('B033', { /* Mantelpiece */
    onPlay: (s, p) => { const n = roundsLeft(s); if (n) AUTO(s, p, 'Mantelpiece: you get ' + n + ' bonus points.', 'B033', 'go', { n }); },
    fx: { go: (s, p, d) => { p.bonus += d.n; } },
    mod: { noRenovate: () => true }
  });
  def('B039', { /* Loom */
    on: { fieldPhase: (s, p) => { const n = sheepN(p), f = n >= 7 ? 3 : n >= 4 ? 2 : n >= 1 ? 1 : 0; if (f) AUTO(s, p, 'Loom: you get ' + f + ' food.', 'B039', 'go', { f }); } },
    fx: { go: (s, p, d) => { p.food += d.f; } },
    score: (s, p) => ({ bonus: Math.floor(sheepN(p) / 3) })
  });
  def('B045', { onPlay: (s, p) => sched(s, p, 'food', 1, nextRounds(s, 3)) });
  def('B047', { on: { useSpace: (s, p, d) => { if (own(p, d) && d.space === 'fishing') AUTO(s, p, 'Herring Pot: 1 food on each of the next 3 round spaces.', 'B047', 'go'); } }, fx: { go: (s, p) => sched(s, p, 'food', 1, nextRounds(s, 3)) } });
  def('B050', { /* Butter Churn */
    on: { fieldPhase: (s, p) => { const f = Math.floor(p.animals.sheep / 3) + Math.floor(p.animals.cattle / 2); if (f) AUTO(s, p, 'Butter Churn: you get ' + f + ' food.', 'B050', 'go', { f }); } },
    fx: { go: (s, p, d) => { p.food += d.f; } }
  });
  def('B056', { /* Brook: the four action spaces above Fishing */
    on: { useSpace: (s, p, d) => { if (own(p, d) && C.aboveFishing(s).includes(d.space)) AUTO(s, p, 'Brook: you get 1 additional food.', 'B056', 'go'); } },
    fx: { go: (s, p) => { p.food++; } }
  });
  def('B057', { on: { roundStart: (s, p) => { if (p.house === 'wood') AUTO(s, p, 'Scullery: you get 1 food.', 'B057', 'go'); } }, fx: { go: (s, p) => { p.food++; } } });
  def('B061', { /* Three-Field Rotation */
    on: { harvestStart: (s, p) => { const empty = A.sowFields(p).length; if (C.grainFields(p) >= 1 && C.vegFields(p) >= 1 && empty >= 1) AUTO(s, p, 'Three-Field Rotation: you get 3 food.', 'B061', 'go'); } },
    fx: { go: (s, p) => { p.food += 3; } }
  });
  def('B062', { /* Pitchfork */
    on: { useSpace: (s, p, d) => { if (own(p, d) && d.space === 'grainSeeds' && s.spaces.farmland && s.spaces.farmland.occ.length) AUTO(s, p, 'Pitchfork: Farmland is occupied, you get 3 food.', 'B062', 'go'); } },
    fx: { go: (s, p) => { p.food += 3; } }
  });
  def('B066', { onPlay: (s, p) => sched(s, p, 'grain', 1, [5, 8, 11, 14]) });
  def('B068', { /* Beanfield: field that can only grow vegetables */
    onPlay: (s, p) => { (p.cardFields = p.cardFields || []).push({ cell: 100, crop: 'veg', name: 'Beanfield' }); } });
  def('B074', { onPlay: (s, p) => { const r = []; for (let i = 2; i <= 14; i += 2) r.push(i); sched(s, p, 'wood', 1, r); } });
  def('B077', { on: { useSpace: (s, p, d) => { if (own(p, d) && d.space === 'dayLaborer') AUTO(s, p, 'Loam Pit: you get 3 clay.', 'B077', 'go'); } }, fx: { go: (s, p) => A.credit(p, 'clay', 3) } });
  def('B080', { /* Hard Porcelain */
    convert: (s, p) => [2, 3, 4].filter(n => p.clay >= n).map(n => ({ id: 'cv:B080:' + n, cv: 'card', n, label: 'Hard Porcelain: ' + n + ' clay → ' + (n - 1) + ' stone' })),
    applyConvert: (s, p, o) => { p.clay -= o.n; A.credit(p, 'stone', o.n - 1); }
  });
  def('B084', { onPlay: (s, p) => sched(s, p, 'boar', 1, nextRounds(s, 2)) });
  def('L061', { on: { harvestStart: (s, p) => AUTO(s, p, 'Bagpipe: you get 1 food.', 'L061', 'go') }, fx: { go: (s, p) => { p.food++; } } });
  def('L062', { /* Broch: exchange stone for bonus at scoring (best exchange) */
    score: (s, p) => ({ bonus: p.stone >= 6 ? 3 : p.stone >= 4 ? 2 : p.stone >= 2 ? 1 : 0 }) });
  def('L063', { onPlay: (s, p) => { const b = s.round <= 6 ? 5 : s.round <= 8 ? 3 : s.round <= 10 ? 2 : s.round <= 12 ? 1 : 0; if (b) AUTO(s, p, 'Whisky Barrels: you get ' + b + ' bonus points.', 'L063', 'go', { b }); }, fx: { go: (s, p, d) => { p.bonus += d.b; } } });
  def('L064', { onPlay: (s, p) => pushIntake(s, p.id, 'cattle', 1), containers: () => [{ kind: 'card', cap: 1, only: 'cattle', cells: [] }] });
})(typeof self !== 'undefined' ? self : this);
