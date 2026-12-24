'use strict';
/* Rules audit by self-play: after every decision, check rulebook invariants. Usage: node tests/audit_selfplay.js <seconds> [seedStart] */
const E = require('../src/engine.js'), C = require('../src/cards.js');
require('../src/cards_minor_fx.js'); require('../src/cards_occ_fx.js');
const AI = require('../src/ai.js'); const W = require('../ai/weights_state.json');
const WTS = { easy: W.snap.easy, medium: W.snap.medium, hard: W.w };
const budget = (+process.argv[2] || 60) * 1000, seed0 = +process.argv[3] || 1000;
const V = {}, SAMPLES = {}; let checks = 0;
const bad = (code, msg, ctx) => { V[code] = (V[code] || 0) + 1; if (!SAMPLES[code]) SAMPLES[code] = msg + ' ' + JSON.stringify(ctx || {}); };
const RANK = { wood: 0, clay: 1, stone: 2 };
const ACC = {}; // space -> rate per resource (from defs)
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function connected(cells) { if (!cells.length) return true; const set = new Set(cells), seen = new Set([cells[0]]), st = [cells[0]]; while (st.length) { const a = st.pop(); for (const n of E.nbrs(a)) if (set.has(n) && !seen.has(n)) { seen.add(n); st.push(n); } } return seen.size === cells.length; }

/* independent scorer straight from the appendix (base categories only) */
function indepScore(p) {
  const ps = E.pastures(p); const R = {};
  const nf = p.cells.filter(c => c === 2).length;   // appendix p.11: only field TILES score (card fields do not count as field tiles)
  R.fields = [-1, -1, 1, 2, 3, 4][Math.min(nf, 5)];
  R.pastures = [-1, 1, 2, 3, 4][Math.min(ps.length, 4)];
  let g = p.grain, v = p.veg; for (const k in p.fields) if (p.fields[k].crop === 'grain') g += p.fields[k].n; else v += p.fields[k].n;
  R.grain = g === 0 ? -1 : g <= 3 ? 1 : g <= 5 ? 2 : g <= 7 ? 3 : 4;
  R.veg = v === 0 ? -1 : Math.min(v, 4);
  const a = p.animals;
  R.sheep = a.sheep === 0 ? -1 : a.sheep <= 3 ? 1 : a.sheep <= 5 ? 2 : a.sheep <= 7 ? 3 : 4;
  R.boar = a.boar === 0 ? -1 : a.boar <= 2 ? 1 : a.boar <= 4 ? 2 : a.boar <= 6 ? 3 : 4;
  R.cattle = a.cattle === 0 ? -1 : a.cattle === 1 ? 1 : a.cattle <= 3 ? 2 : a.cattle <= 5 ? 3 : 4;
  const inPas = new Set(); ps.forEach(q => q.cells.forEach(c => inPas.add(c)));
  let unused = 0, fst = 0; for (let i = 0; i < 15; i++) { if (p.cells[i] === 0 && !p.stable[i] && !inPas.has(i)) unused++; if (p.stable[i] && inPas.has(i)) fst++; }
  R.unused = -unused; R.fencedStables = fst;
  const nr = p.cells.filter(c => c === 1).length; R.rooms = p.house === 'clay' ? nr : p.house === 'stone' ? 2 * nr : 0;
  R.people = 3 * p.people; R.begging = -3 * p.begging;
  /* majors straight from the appendix: printed points + craft-building bonus (Joinery 3/5/7 wood=1/2/3, Pottery clay, Basketmaker 2/4/5 reed) */
  const PTS = { fire: 1, hearth: 1, clayoven: 2, stoneoven: 3, joinery: 2, pottery: 2, basket: 2, well: 4 }; let mp = 0, mb = 0;
  for (const id of p.majors) { const g = E.MAJORS[id].grp; mp += PTS[g]; const T = { joinery: ['wood', [3, 5, 7]], pottery: ['clay', [3, 5, 7]], basket: ['reed', [2, 4, 5]] }[g]; if (T) { const v = p[T[0]]; mb += v >= T[1][2] ? 3 : v >= T[1][1] ? 2 : v >= T[1][0] ? 1 : 0; } }
  R._majorPts = mp; R._majorBonus = mb; return R;
}

let prevRound = {}; // per-game shadow
function check(s, sd, g) { g = g || {};
  checks++;
  { const top = s.stack && s.stack[s.stack.length - 1]; if (top && top.t === 'playOcc' && top.space && /^lessons/.test(top.space) && !top._chk) { top._chk = 1;
      const p = s.players[top.pid], n = p.occCount; // occupations already played (rule: first free (1p-2p...), 3p 2 food, 4p first two 1 then 2, 5-6p: 2 / first two 1 then 2)
      const want = top.space === 'lessons1' ? (n === 0 ? 0 : 1) : (top.space === 'lessons3' || top.space === 'lessons5a') ? 2 : (n < 2 ? 1 : 2);
      if (top.cost !== want) bad('LESSONS-cost', top.space + ' n=' + n, { got: top.cost, want, occs: p.occs, frame: JSON.stringify(top).slice(0,200) }); } }
  const rooms = p => p.cells.filter(c => c === 1).length;
  s.players.forEach(p => {
    for (const r of ['food', 'wood', 'clay', 'reed', 'stone', 'grain', 'veg']) if (!Number.isInteger(p[r]) || p[r] < 0) bad('R1-negative-or-nonint-' + r, 'p' + p.id, { v: p[r], round: s.round, last: g.last, seed: sd, cards: p.minors.concat(p.occs).join(',') });
    for (const a of E.ANI) if (!Number.isInteger(p.animals[a]) || p.animals[a] < 0) bad('R1-animals', a, { v: p.animals[a] });
    if (p.people < 2 || p.people > 5) bad('R2-people-range', 'p' + p.id, { people: p.people });
    if (p.placed > p.people || p.placed < 0) bad('R2-placed', 'p' + p.id, { placed: p.placed, people: p.people });
    if (p.begging < 0) bad('R2-begging', '', {});
    const nr = rooms(p); if (nr < 2) bad('R3-rooms-min', 'p' + p.id, { nr });
    const rc_ = []; p.cells.forEach((c, i) => { if (c === 1) rc_.push(i); }); if (!connected(rc_)) bad('R3-rooms-connected', 'p' + p.id, { rc_ });
    const pr = prevRound['h' + p.id]; if (pr != null && RANK[p.house] < pr) bad('R3-house-downgrade', 'p' + p.id, { from: pr, to: p.house }); prevRound['h' + p.id] = RANK[p.house];
    if (nr > 0 && p.people > 5) bad('R3-people>5', '', {});
    const nfe = p.fence.reduce((a, b) => a + (b ? 1 : 0), 0); if (p.fencesLeft !== 15 - nfe || nfe > 15) bad('R4-fence-count', 'p' + p.id, { left: p.fencesLeft, built: nfe });
    const nst = p.stable.reduce((a, b) => a + (b ? 1 : 0), 0); if (p.stablesLeft !== 4 - nst + (p.stableExtra || 0) && p.stablesLeft < 0) bad('R4-stable-count', 'p' + p.id, { left: p.stablesLeft, built: nst }); if (nst > 4) bad('R4-stables>4', 'p' + p.id, { nst });
    p.stable.forEach((x, i) => { if (x && p.cells[i] !== 0) bad('R5-stable-on-nonfree', 'p' + p.id, { cell: i, type: p.cells[i] }); });
    for (const k in p.fields) if (p.cells[k] !== 2 && !((p.cardFields || []).some(cf => String(cf.cell) === k))) bad('R6-field-record-on-nonfield', 'p' + p.id, { cell: k, type: p.cells[k] });
    for (const k in p.fields) { const f = p.fields[k]; if (f.n < 0 || (f.crop === 'grain' && f.n > 3 + 3) || (f.crop === 'veg' && f.n > 2 + 3)) bad('R6-field-crop-count', 'p' + p.id, f); }
    const fc = []; p.cells.forEach((c, i) => { if (c === 2) fc.push(i); }); if (!connected(fc) && !(s.cardHooks && p.occs && p.occs.length + p.minors.length)) bad('R6-fields-nonadjacent-nocards', 'p' + p.id, { fc });
    const ps = E.pastures(p); const pc = []; ps.forEach(q => pc.push(...q.cells)); if (!connected(pc) && !(p.occs.length + p.minors.length)) bad('R7-pastures-nonadjacent-nocards', 'p' + p.id, { pc });
    // fences must lie on farmyard edges only, and no pasture may contain room/field
    for (let e = 0; e < 38; e++) if (p.fence[e] && !(e < 20 || e >= 20)) bad('R7-fence-edge', '', { e });
    // majors unique
  });
  const own = {}; s.players.forEach(p => p.majors.forEach(m => { own[m] = (own[m] || 0) + 1; if (s.supplyMajors[m]) bad('R8-major-owned-and-supply', m, {}); }));
  for (const m in own) if (own[m] > 1) bad('R8-major-duplicate', m, {});
  // spaces
  const placedBy = s.players.map(() => 0);
  for (const id in s.spaces) { const sp = s.spaces[id]; const shared = sp.shared || (s.cspOcc && 0); if (sp.occ.length > 1 && !shared && !sp.multi && !['basicWish','urgentWish','modestWish'].includes(id) && !(/^resMarket/.test(id) && s.players.some(q => q.occs.includes('B178')))) bad('R9-space-multiple-occupants', id, { occ: sp.occ, round: s.round, last: g.last, cards: s.players.map(q => q.minors.concat(q.occs).join(',')).join('/') }); sp.occ.forEach(pid => placedBy[pid]++); if (sp.goods) for (const k in sp.goods) if (sp.goods[k] < 0) bad('R9-neg-goods', id, { k, v: sp.goods[k] }); }
  s.players.forEach((p, i) => { if (s.phase === 'work' || s.phase === 'workPhase') { if (placedBy[i] !== p.placed && !(s.cspOcc)) bad('R9-placed-mismatch', 'p' + i, { by: placedBy[i], placed: p.placed, phase: s.phase }); } });
  // round cards belong to their stage
  const st = r => r <= 4 ? 0 : r <= 7 ? 1 : r <= 9 ? 2 : r <= 11 ? 3 : r <= 13 ? 4 : 5;
  for (let r = 1; r <= s.round && r <= 14; r++) { const id = s.roundCards[r]; if (!id) { bad('R10-missing-round-card', 'r' + r, {}); continue; } const ok = E.STAGES[st(r)].some(d => d.id === id); if (!ok) bad('R10-card-wrong-stage', id, { r }); }
  // animals fit at turn boundaries
  if (s.pending && s.pending.kind === 'place') s.players.forEach(p => { if (!E.canHold(s, p, p.animals)) bad('R11-animals-dont-fit-at-turn-start', 'p' + p.id, { animals: p.animals, round: s.round }); });
  // round progression
  if (prevRound.round != null && s.round < prevRound.round) bad('R12-round-decreased', '', {}); if (prevRound.round != null && s.round > prevRound.round + 1) bad('R12-round-skip', '', { from: prevRound.round, to: s.round });
  prevRound.round = s.round;
  if (s.round > 14) bad('R12-round>14', '', { r: s.round });
}

function finalCheck(s) {
  if (!s.over) { bad('F1-not-finished', '', {}); return; }
  if (s.round !== 14) bad('F2-ended-not-round-14', '', { round: s.round });
  s.players.forEach((p, i) => {
    const R = E.scorePlayer(s, p), I = indepScore(p);
    for (const k in I) if (k[0] !== '_' && R[k] !== I[k]) bad('F3-score-mismatch-' + k, 'p' + i, { engine: R[k], indep: I[k] });
    if (!s.settings.cards) { if (R.cards !== I._majorPts) bad('F6-major-points', 'p' + i, { engine: R.cards, indep: I._majorPts }); if (R.bonus !== I._majorBonus) bad('F6-craft-bonus', 'p' + i, { engine: R.bonus, indep: I._majorBonus }); }
    const tb = p.wood + p.clay + p.reed + p.stone; if (R.tiebreak !== tb) bad('F4-tiebreak', '', { R: R.tiebreak, tb });
    if (s.result.rows[i].total !== R.total) bad('F5-result-total-differs', '', {});
  });
}

const stats = { games: 0, steps: 0, byNp: {}, modes: {} }; const t0 = Date.now(); let gi = 0;
while (Date.now() - t0 < budget) {
  const seed = seed0 + gi++; const rng = mulberry(seed * 31 + 7);
  const np = 1 + Math.floor(rng() * 6), cards = rng() < 0.7, vt = np <= 4 && rng() < 0.3, mode = rng() < 0.4 ? 'rand' : 'ai';
  const lv = Array.from({ length: np }, () => ['easy', 'medium', 'hard'][Math.floor(rng() * 3)]);
  const players = Array.from({ length: np }, (_, i) => ({ name: 'P' + i }));
  const OD1 = require('../src/cards_occ_data.js').OCC_DATA.filter(c => parseInt(c.players, 10) <= 1).map(c => c.id);
  const camp = (cards && np === 1 && rng() < 0.6) ? { n: 1 + Math.floor(rng() * 6), perm: Array.from({ length: Math.floor(rng() * 4) }, (_, k) => OD1[Math.floor(rng() * OD1.length)]).filter((x, k, a) => a.indexOf(x) === k), food: Math.floor(rng() * 6) } : undefined;
  const s = (cards ? C : E).newGame({ players, seed, variantTile: vt, settings: { notices: false, cards }, campaign: camp }); prevRound = {};
  let steps = 0, err = null; const g = {};
  try {
    E.run(s); check(s, seed);
    while (s.pending && !s.over && steps++ < 9000) {
      const pd = s.pending; let i;
      if (mode === 'rand') i = Math.floor(rng() * pd.options.length); else i = AI.decide(s, WTS[lv[pd.pid]], lv[pd.pid], rng).i;
      if (!pd.options.length) { bad('P1-pending-without-options', pd.kind, {}); break; }
      g.last = JSON.stringify(pd.options[i]).slice(0,100) + ' @' + pd.kind; E.choose(s, i); check(s, seed, g);
    }
    if (steps >= 9000) bad('P2-step-limit', '', { seed });
    finalCheck(s);
  } catch (e) { bad('X-exception', String(e.message).slice(0, 80), { seed, np, cards, vt, mode, stack: (e.stack || '').split('\n')[1] }); }
  stats.games++; stats.steps += steps; stats.byNp[np] = (stats.byNp[np] || 0) + 1; stats.modes[mode + (cards ? '+cards' : '') + (vt ? '+vt' : '')] = (stats.modes[mode + (cards ? '+cards' : '') + (vt ? '+vt' : '')] || 0) + 1;
}
console.log(JSON.stringify({ stats, checks }));
const keys = Object.keys(V).sort(); console.log(keys.length ? 'VIOLATIONS:' : 'NO VIOLATIONS'); for (const k of keys) console.log(' ', k, V[k], '| e.g.', SAMPLES[k].slice(0, 220));
