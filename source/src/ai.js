'use strict';
/* Self-learning AI for Agricola.
   Every decision (placing a person, building, sowing, fencing, card choices, conversions, ...) is chosen from the options the engine offers.
   Each option is scored by a learned afterstate value V(state) = w . phi(state) (predicting the final score margin). Options are picked with a
   softmax whose temperature depends on the difficulty level, so optional decisions are NOT always taken: they come from what was learned.
   Weights are learned by self-play (Monte-Carlo regression onto the final margin). Levels = training checkpoints + temperature. */
(function (root) {
  const A = (typeof require !== 'undefined') ? require('./engine.js') : root.Agricola;
  const C = (typeof require !== 'undefined') ? require('./cards.js') : root.AgricolaCards;
  const ANI = ['sheep', 'boar', 'cattle'];

  function cloneState(s) { const h = s.cardHooks, lg = s.log; s.cardHooks = undefined; s.log = []; /* el registro solo se escribe, nunca se lee: no se copia (60% del coste) */ let c; try { c = JSON.parse(JSON.stringify(s)); } finally { s.cardHooks = h; s.log = lg; } c.cardHooks = h; return c; }

  /* ---------- features ---------- */
  const NF = 96;
  function oppStats(s, pid) { let best = -1e9, mean = 0, n = 0; for (const q of s.players) if (q.id !== pid) { const t = A.scorePlayer(s, q).total; if (t > best) best = t; mean += t; n++; } return n ? { best, mean: mean / n, n } : { best: 0, mean: 0, n: 0 }; }
  function features(s, pid, opp) {
    const p = s.players[pid], f = new Float64Array(NF); let k = 0;
    const put = v => { f[k++] = v; };
    const R = A.scorePlayer(s, p);
    opp = opp || oppStats(s, pid); const best = opp.best, mean = opp.mean, n = opp.n;
    const rl = (14 - s.round) / 14, rf = s.round / 14;
    put(1);
    put(R.total / 30); put((R.total - best) / 20); put((R.total - mean) / 20);
    put(R.fields / 4); put(R.pastures / 4); put(R.grain / 4); put(R.veg / 4); put(R.sheep / 4); put(R.boar / 4); put(R.cattle / 4); put(R.unused / 8); put(R.fencedStables / 4); put(R.rooms / 10); put(R.cards / 10); put(R.bonus / 10); put(R.begging / 6);
    const res = ['wood', 'clay', 'reed', 'stone', 'grain', 'veg'];
    for (const r of res) { put(Math.min(p[r], 12) / 6); put(Math.min(p[r], 12) / 6 * rl); }
    put(Math.min(p.food, 15) / 8); put(Math.min(p.food, 15) / 8 * rl);
    const fr = A.foodReachOf(p); put(Math.min(fr, 30) / 15);
    const next = [4, 7, 9, 11, 13, 14].find(h => h >= Math.max(1, s.round)) || 14;
    const need = p.people * (s.np === 1 ? 3 : 2); put((fr - need) / 10); put(Math.max(0, need - fr) / 10);
    put(p.people / 5); put(p.people / 5 * rl); put(A.rooms(p) / 5); put((A.rooms(p) - p.people) / 3);
    put(p.house === 'clay' ? 1 : 0); put(p.house === 'stone' ? 1 : 0);
    const nfields = A.fieldCount(p) + (p.cardFields || []).length; let planted = 0, crops = 0;
    for (const c in p.fields) { planted++; crops += p.fields[c].n; }
    put(nfields / 5); put(planted / 5); put(crops / 12); put((nfields - planted) / 5);
    const ps = A.pastures(p); let cap = 0; for (const q of ps) cap += q.cap;
    put(ps.length / 4); put(cap / 16);
    for (const a of ANI) { put(p.animals[a] / 6); put(p.animals[a] / 6 * rl); }
    const totA = p.animals.sheep + p.animals.boar + p.animals.cattle; put(totA / 10);
    let stables = 0; for (let i = 0; i < A.NC; i++) if (p.stable[i]) stables++;
    put(stables / 4); put(p.fencesLeft / 15);
    const cookers = p.majors.filter(id => A.MAJORS[id].cook).length, bakers = p.majors.filter(id => A.MAJORS[id].bake).length;
    put(cookers); put(bakers); put(p.majors.length / 5); put(p.majors.length / 5 * rl);
    put(p.minors.length / 5); put(p.occs.length / 5); put(p.hand.minor.length / 7); put(p.hand.occ.length / 7);
    put(p.placed / Math.max(1, p.homePeople || p.people)); put(rf); put(rl); put(rf * rf);
    put(p.begging / 3); put(p.begging / 3 * rf);
    put(s.start === pid ? 1 : 0);
    // opponent comparisons
    let oppPeople = 0, oppRooms = 0; for (const q of s.players) if (q.id !== pid) { oppPeople += q.people; oppRooms += A.rooms(q); }
    if (n) { put((p.people - oppPeople / n) / 3); put((A.rooms(p) - oppRooms / n) / 3); } else { put(0); put(0); }
    // upcoming harvest pressure
    put((next - s.round) / 7); put(Math.min(1, (next - s.round) / 3) * Math.max(0, need - fr) / 10);
    // goods on accumulation spaces still available (opportunity)
    let acc = 0; for (const id in s.spaces) { const q = s.spaces[id]; if (q.t === 'a' && (!q.round || q.revealed) && !q.occ.length) for (const g in q.goods) acc += q.goods[g]; }
    put(Math.min(acc, 40) / 20);
    while (k < NF) f[k++] = 0;
    return f;
  }

  /* ---------- policy ---------- */
  function newWeights() { const w = new Float64Array(NF); w[1] = 0.4; w[2] = 0.4; w[3] = 0.2; return w; }
  const dot = (w, f) => { let s = 0; for (let i = 0; i < NF; i++) s += w[i] * f[i]; return s; };
  const LEVELS = {
    easy: { temp: 0.60, eps: 0.25 },
    medium: { temp: 0.20, eps: 0.08 },
    hard: { temp: 0.05, eps: 0.0 }
  };
  const MAXCAND = 10;

  function candidates(s, pend, rng) {
    const o = pend.options; let idx = o.map((_, i) => i);
    if (idx.length <= MAXCAND) return idx;
    // keep structural options (done/none/no/skip) + a random sample
    const keep = idx.filter(i => /^(done|none|no|skip|beg)$/.test(o[i].id));
    const rest = idx.filter(i => !keep.includes(i));
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    return keep.concat(rest.slice(0, MAXCAND - keep.length));
  }

  /* play an option on a clone and resolve the rest of the same macro-action greedily with the current weights (1-ply) */
  function afterstate(s, pend, i, w, rng, depth, opp) {
    const c = cloneState(s); const pid = pend.pid;
    A.choose(c, i); let guard = 0;
    while (c.pending && !c.over && guard++ < 12 && c.pending.pid === pid && c.pending.kind !== 'place' && c.pending.kind !== 'notice' && depth < 2) {
      const j = pickGreedy(c, w, rng, depth + 1, opp);
      A.choose(c, j);
    }
    return c;
  }
  function pickGreedy(s, w, rng, depth, opp) {
    const pend = s.pending, cand = candidates(s, pend, rng);
    if (cand.length === 1) return cand[0];
    let bi = cand[0], bv = -1e18;
    for (const i of cand) { const c = afterstate(s, pend, i, w, rng, depth, opp); const v = dot(w, features(c, pend.pid, opp)); if (v > bv) { bv = v; bi = i; } }
    return bi;
  }

  /* choose an option for the current pending decision. Returns {i, phi} (phi = features of the chosen afterstate) */
  /* learned card values for the optional card decisions (drafting, living hand): cv[cardId], '_draw:occ|minor', '_keep' */
  let CV = {};
  const setCV = v => { CV = v || {}; }, getCV = () => CV;
  function cardDecision(s, pend, level, rng) {
    const o = pend.options, lv = typeof level === 'string' ? LEVELS[level] : level;
    const deckV = t => (CV['_draw:' + t] || 0);
    const vals = o.map(x => {
      if (pend.kind === 'draft') return CV[x.card] || 0;
      if (x.id === 'done' || x.id === 'none') return CV._keep || 0;
      if (x.id.indexOf('draw:') === 0) return deckV(x.type);
      if (x.card) return deckV(x.type) - (CV[x.card] || 0);                // exchange: expected new card minus the one given up
      return 0;
    });
    let pick;
    if (rng() < lv.eps) pick = Math.floor(rng() * o.length);
    else { const mx = Math.max(...vals); const ps = vals.map(v => Math.exp((v - mx) / Math.max(1e-6, lv.temp))); const sum = ps.reduce((a, b) => a + b, 0); let r = rng() * sum; pick = 0; for (let k = 0; k < ps.length; k++) { r -= ps[k]; if (r <= 0) { pick = k; break; } } }
    return { i: pick, phi: null };
  }
  const CARD_KINDS = { draft: 1, livingDraw: 1, livingSwap: 1, livingHarvest: 1, livingHarvestDraw: 1 };
  function learnCards(s, scores, lr) {
    const np = scores.length;
    s.players.forEach((p, pid) => {
      let mean = 0; for (let j = 0; j < np; j++) if (j !== pid) mean += scores[j]; mean = np > 1 ? mean / (np - 1) : 0;
      const m = (scores[pid] - mean) / 20;
      const upd = (k, tg) => { CV[k] = (CV[k] || 0) + lr * (tg - (CV[k] || 0)); };
      p.occs.concat(p.minors).forEach(id => upd(id, m));
      p.hand.occ.concat(p.hand.minor).forEach(id => upd(id, 0));          // kept but never played: no contribution
      (p.flags.drawn || []).forEach(id => upd('_draw:' + C.INFO[id].kind, p.occs.includes(id) || p.minors.includes(id) ? m : 0));
    });
  }
  function decide(s, w, level, rng, record) {
    const pend = s.pending, o = pend.options;
    if (pend.kind === 'notice') return { i: 0 };
    if (CARD_KINDS[pend.kind]) return cardDecision(s, pend, level, rng);
    const cand = candidates(s, pend, rng);
    if (cand.length === 1) return { i: cand[0], phi: null };
    const lv = typeof level === 'string' ? LEVELS[level] : level;
    const vals = [], phis = []; const opp = oppStats(s, pend.pid);
    for (const i of cand) { const c = afterstate(s, pend, i, w, rng, 0, opp); const phi = features(c, pend.pid, opp); phis.push(phi); vals.push(dot(w, phi)); }
    let pick;
    if (rng() < lv.eps) pick = Math.floor(rng() * cand.length);
    else { // softmax over values (values are in units of ~ final-margin/10)
      const mx = Math.max(...vals); const ps = vals.map(v => Math.exp((v - mx) / Math.max(1e-6, lv.temp))); const sum = ps.reduce((a, b) => a + b, 0);
      let r = rng() * sum; pick = 0; for (let k = 0; k < ps.length; k++) { r -= ps[k]; if (r <= 0) { pick = k; break; } }
    }
    return { i: cand[pick], phi: phis[pick] };
  }

  function mulberry(seed) { let a = seed | 0; return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /* ---------- self-play training ---------- */
  function playGame(np, seed, weightsPerSeat, levelPerSeat, opts) {
    opts = opts || {}; const rng = mulberry(seed * 7 + 1);
    const s = C.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed, variantTile: !!opts.variantTile, settings: { notices: false, variants: opts.variants || undefined } });
    A.run(s); const traj = s.players.map(() => []); let steps = 0;
    while (s.pending && !s.over && steps++ < 8000) {
      const pid = s.pending.pid, d = decide(s, weightsPerSeat[pid], levelPerSeat[pid], rng);
      if (d.phi) traj[pid].push(d.phi);
      A.choose(s, d.i);
    }
    const sc = s.over ? s.result.rows.map(r => r.total) : s.players.map(p => A.scorePlayer(s, p).total);
    if (opts.cvLr) learnCards(s, sc, opts.cvLr);
    return { s, traj, scores: sc, steps };
  }
  function trainStep(w, traj, scores, lr) {
    const np = scores.length;
    for (let pid = 0; pid < np; pid++) {
      let mean = 0; for (let j = 0; j < np; j++) if (j !== pid) mean += scores[j]; mean = np > 1 ? mean / (np - 1) : 0;
      const target = (scores[pid] - mean) / 20; // same scale as feature 'margin'
      for (const phi of traj[pid]) { let nn = 1; for (let i = 0; i < NF; i++) nn += phi[i] * phi[i]; const err = target - dot(w, phi); const g = lr * err / nn; for (let i = 0; i < NF; i++) w[i] += g * phi[i]; }
    }
  }

  const api = { setCV, getCV, learnCards, features, NF, newWeights, decide, playGame, trainStep, cloneState, LEVELS, dot, mulberry, candidates };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.AgricolaAI = api;
})(typeof self !== 'undefined' ? self : this);
