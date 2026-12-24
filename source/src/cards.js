'use strict';
/* Agricola card layer: hands, prerequisites, playing cards, event bus (on), modifiers (mod), scoring, conversions.
   Card effect definitions live in cards_minor_fx.js / cards_occ_fx.js and register through Cards.def(id, def).
   def = { on:{event:(s,p,d,st)=>{}}, mod:{key:(s,p,v,d,st)=>v}, onPlay(s,p), fx:{name:(s,p,data)=>{}}, score(s,p)->{pts,bonus},
           containers(s,p)->[], convert(s,p,harvest)->[], applyConvert(s,p,o) } */
(function (root) {
  const A = (typeof require !== 'undefined') ? require('./engine.js') : root.Agricola;
  const MD = (typeof require !== 'undefined') ? require('./cards_minor_data.js').MINOR_DATA : root.AgricolaMinorData.MINOR_DATA;
  const OD = (typeof require !== 'undefined') ? require('./cards_occ_data.js').OCC_DATA : root.AgricolaOccData.OCC_DATA;
  const { push, ask, gain, credit, pay, log, pushIntake, rooms, ANI } = A;

  const DEFS = {}, INFO = {};
  MD.forEach(c => { INFO[c.id] = Object.assign({ kind: 'minor' }, c); });
  OD.forEach(c => { INFO[c.id] = Object.assign({ kind: 'occ' }, c); });
  const def = (id, d) => { DEFS[id] = d; };
  const WOOD_SP = s => Object.keys(s.spaces).filter(k => s.spaces[k].t === 'a' && s.spaces[k].acc && s.spaces[k].acc.wood);
  const accSpaces = (s, res) => Object.keys(s.spaces).filter(k => { const q = s.spaces[k]; return q.t === 'a' && q.acc && q.acc[res] && (!q.round || q.revealed); });
  const isAcc = (s, space, res) => { const q = s.spaces[space]; return !!(q && q.t === 'a' && q.acc && q.acc[res]); };
  const roundsLeft = s => 14 - s.round;

  /* ---------- helpers ---------- */
  const st = (p, id) => { p.cs = p.cs || {}; return (p.cs[id] = p.cs[id] || {}); };
  // read-only evaluation (mod/score/convert/containers, also used by the AI's lookahead): an empty card state created only to read must not stay in the game state
  const peek = (p, id, f) => { const hadCs = !!p.cs, had = !!(p.cs && p.cs[id]); const o = st(p, id); const r = f(o); if (!had && Object.keys(o).length === 0) { delete p.cs[id]; if (!hadCs && Object.keys(p.cs).length === 0) delete p.cs; } return r; };
  const owned = p => p.minors.concat(p.occs);
  const ownerDefs = p => owned(p).map(id => [id, DEFS[id]]).filter(x => x[1]);
  const order = s => { const o = []; for (let i = 0; i < s.np; i++) o.push(s.players[(s.start + i) % s.np]); return o; };
  const sched = (s, p, res, n, rounds) => { for (const r of rounds) if (r > s.round && r <= 14) (s.roundGoods[r] = s.roundGoods[r] || []).push({ pid: p.id, res, n }); };
  const nextRounds = (s, n) => { const o = []; for (let i = 1; i <= n; i++) o.push(s.round + i); return o; };
  const give = (s, p, goods) => { gain(s, p, goods); for (const a of ANI) if (goods[a]) pushIntake(s, p.id, a, goods[a]); };
  const goodsStr = g => Object.keys(g).map(k => g[k] + ' ' + k).join(', ');
  function AUTO(s, p, text, card, fx, data) { push(s, { t: 'cardAuto', pid: p.id, text, card, fx, data: data || {} }); }
  function ASK(s, p, card, prompt, options, fx, data) { push(s, { t: 'cardAsk', pid: p.id, prompt, options, card, fx, data: data || {} }); }
  /* convenience: a Yes/No question; yes runs fx */
  function YN(s, p, card, prompt, yesLabel, fx, data) { ASK(s, p, card, prompt, [{ id: 'yes', label: yesLabel }, { id: 'no', label: 'No' }], fx, data); }

  /* ---------- hand / deal ---------- */
  function deal(s, camp, N) {
    N = N || 7;
    const np = s.np, minPl = np;
    const perm = camp && np === 1 ? (camp.perm || []).filter(id => INFO[id]) : [];
    const keep = camp && camp.mp && np > 1 ? (camp.keep || []).slice(0, np) : [];            // multiplayer campaign: one kept occupation per player
    const occ = OD.filter(c => parseInt(c.players, 10) <= np && !perm.includes(c.id) && !keep.includes(c.id)).map(c => c.id);
    let min = MD.map(c => c.id);
    A.shuffle(s, occ); A.shuffle(s, min);
    if (np === 1 && s.handPick) {      // solo: "you can choose your hand cards"; the rest of the hand is drawn at random
      const take = (arr, picks, max) => { const ok = []; for (const id of (Array.isArray(picks) ? picks : [])) if (arr.includes(id) && !ok.includes(id) && ok.length < max) ok.push(id); const rest = arr.filter(x => !ok.includes(x)); arr.length = 0; ok.concat(rest).forEach(x => arr.push(x)); };
      take(occ, s.handPick.occ, N - perm.length); take(min, s.handPick.minor, N);
    }
    s.cardDeck = { occ: occ.slice(N * np - (np === 1 ? perm.length : 0)), minor: min.slice(N * np) };
    s.players.forEach((p, i) => { p.hand.occ = occ.slice(i * N, i * N + N - perm.length); p.hand.minor = min.slice(i * N, i * N + N); });
    if (camp && camp.mp && np > 1) {
      s.campaign = { mp: true, n: camp.n, keep: keep.slice() };
      keep.forEach((id, i) => { if (!id || !INFO[id]) return; const p = s.players[i]; p.occs.push(id); const D = DEFS[id]; if (D && D.onPlay) D.onPlay(s, p); });   // kept occupation: face up in front of you, no action and no occupation cost
    }
    if (camp && np === 1) {
      s.campaign = { n: camp.n, goal: campGoal(camp.n), perm: perm.slice() };
      const p = s.players[0]; p.food += camp.food || 0;
      // permanent occupations: in front of you before the game starts, no action and no occupation cost (they do not count as "played" for the Lessons cost tiers)
      for (const id of perm) { p.occs.push(id); const D = DEFS[id]; if (D && D.onPlay) D.onPlay(s, p); }
    }
  }

  /* ---------- prerequisites ---------- */
  function unusedCount(p) { let n = 0; const ps = A.pastures(p); for (let i = 0; i < A.NC; i++) if (p.cells[i] === 0 && !p.stable[i] && !A.cellFenced(p, ps, i)) n++; return n; }
  function grainFields(p) { let n = 0; for (const k in p.fields) if (p.fields[k].crop === 'grain') n++; return n; }
  function vegFields(p) { let n = 0; for (const k in p.fields) if (p.fields[k].crop === 'veg') n++; return n; }
  function prereqOk(s, p, c) {
    const q = c.pre; if (!q) return true;
    if (q.occupations != null && p.occs.length < q.occupations) return false;
    if (q.occupationsExact != null && p.occs.length !== q.occupationsExact) return false;
    if (q.occupationsMax != null && p.occs.length > q.occupationsMax) return false;
    if (q.grainFields != null && grainFields(p) < q.grainFields) return false;
    if (q.vegFields != null && vegFields(p) < q.vegFields) return false;
    if (q.allUsed && unusedCount(p) > 0) return false;
    if (q.sheep != null && p.animals.sheep < q.sheep) return false;
    if (q.house && !q.house.includes(p.house)) return false;
    if (q.clay != null && p.clay < q.clay) return false;
    if (q.noAnimals && (p.animals.sheep + p.animals.boar + p.animals.cattle) > 0) return false;
    if (q.onSpace) { const sp = s.spaces[q.onSpace]; if (!sp || !sp.occ.includes(p.id)) return false; }
    return true;
  }
  function minorCost(s, p, c) {
    const cost = Object.assign({}, c.cost);
    if (c.perPerson) for (const k in c.perPerson) cost[k] = (cost[k] || 0) + c.perPerson[k] * p.people;
    return A.afford ? mod(s, p, 'impCost', cost, { minor: c.id }) : cost;
  }
  const canPay = (p, cost) => { for (const k in cost) { const have = ANI.includes(k) ? p.animals[k] : p[k]; if ((have || 0) < cost[k]) return false; } return true; };
  const payAll = (p, cost) => { for (const k in cost) { if (ANI.includes(k)) p.animals[k] -= cost[k]; else p[k] -= cost[k]; } };
  const costStr = c => Object.keys(c).length ? Object.keys(c).map(k => c[k] + ' ' + k).join(' + ') : 'free';

  /* ---------- events & modifiers ---------- */
  const psig = p => A.pastures(p).map(q => q.cells.join('.')).sort();
  function on(s, ev, d) {
    if (ev === 'fenced') { const p = s.players[d.pid]; const old = p.flags.pastSig || []; d.newPastures = A.pastures(p).filter(q => !old.includes(q.cells.join('.'))); const oldc = p.flags.fencedCells || []; const nowc = []; A.pastures(p).forEach(q => q.cells.forEach(c => nowc.push(c))); d.newCells = nowc.filter(c => !oldc.includes(c)); p.flags.fencedCells = nowc; p.flags.pastSig = psig(p); }
    for (const p of order(s)) for (const [id, D] of ownerDefs(p)) if (D.on && D.on[ev]) D.on[ev](s, p, d, st(p, id));
  }
  function mod(s, p, key, v, d) {
    for (const [id, D] of ownerDefs(p)) if (D.mod && D.mod[key]) v = peek(p, id, o => D.mod[key](s, p, v, d || {}, o));
    return v;
  }

  /* ---------- playing minors ---------- */
  function minorOptions(s, p) {
    const out = [];
    for (const id of p.hand.minor) {
      const c = INFO[id]; if (!c) continue;
      if (!prereqOk(s, p, c)) continue;
      const cost = minorCost(s, p, c);
      if (!canPay(p, cost)) continue;
      if (DEFS[id] && DEFS[id].canPlay && !DEFS[id].canPlay(s, p)) continue;
      out.push({ id: 'minor:' + id, minor: id, cost, label: c.name + ' (' + costStr(cost) + (c.vp ? ', ' + c.vp + ' VP' : '') + ')' });
    }
    return out;
  }
  function applyMinor(s, p, o) {
    const c = INFO[o.minor]; payAll(p, o.cost);
    p.hand.minor.splice(p.hand.minor.indexOf(c.id), 1);
    log(s, p.name + ' plays minor improvement ' + c.name, p.id);
    livingDrawPush(s, p);
    if (c.travel) {
      if (s.np > 1) { const nx = s.players[(p.id + 1) % s.np]; nx.hand.minor.push(c.id); log(s, c.name + ' passes to ' + nx.name, p.id); }
    } else p.minors.push(c.id);
    // travelling cards: the effect still happens, the card is not kept
    const D = DEFS[c.id];
    if (!c.travel) { /* owned from now on */ }
    if (D && D.onPlay) D.onPlay(s, p);
    on(s, 'improvementBuilt', { pid: p.id, minor: c.id });
  }
  function FRplayMinor(s, f) {
    const p = s.players[f.pid]; const opts = minorOptions(s, p);
    if (!opts.length) { s.stack.pop(); return; }
    if (f.optional) opts.push({ id: 'none', label: 'Do not play a minor improvement' });
    return ask(s, p.id, 'playMinor', 'Play a minor improvement', opts);
  }
  function ansMinor(s, f, o) { const p = s.players[f.pid]; s.stack.pop(); if (o.id === 'none') return; applyMinor(s, p, o); }

  /* ---------- playing occupations ---------- */
  /* Village Idiot (B176): "is your lone occupation" -> it can only be played as the first occupation, and no other occupation may be played while it is in front of you. */
  function occPlayable(p, id) { if (p.occs.includes('B176')) return false; if (id === 'B176' && p.occs.length > 0) return false; return true; }
  function FRplayOcc(s, f) {
    const p = s.players[f.pid];
    const cost = mod(s, p, 'occCost', f.cost, {});
    f.cost2 = cost;
    const playable = p.hand.occ.filter(id => INFO[id] && occPlayable(p, id));
    if (!playable.length || A.foodReachOf(p) < cost) { s.stack.pop(); return; }
    const opts = playable.map(id => ({ id: 'occ:' + id, occ: id, label: INFO[id].name }));
    if (f.optional) opts.push({ id: 'none', label: 'Do not play an occupation' });
    return ask(s, p.id, 'playOcc', 'Play an occupation (cost ' + cost + ' food)', opts);
  }
  function ansOcc(s, f, o) {
    const p = s.players[f.pid]; s.stack.pop();
    if (o.id === 'none') return;
    const c = INFO[o.occ];
    on(s, 'beforeOcc', { pid: p.id, occ: c.id, cost: f.cost2 });
    p.hand.occ.splice(p.hand.occ.indexOf(c.id), 1); p.occs.push(c.id); p.occCount++;
    log(s, p.name + ' plays occupation ' + c.name, p.id);
    livingDrawPush(s, p);
    push(s, { t: 'cardPlay', pid: p.id, occ: c.id });
    if (f.cost2 > 0) { push(s, { t: 'payFood', pid: p.id, n: f.cost2 }); on(s, 'foodPaidLessons', { pid: p.id, n: f.cost2, space: f.space }); }
  }
  function FRcardPlay(s, f) {
    const p = s.players[f.pid]; s.stack.pop();
    const D = DEFS[f.occ]; if (D && D.onPlay) D.onPlay(s, p);
    on(s, 'occPlayed', { pid: p.id, occ: f.occ });
  }

  /* ---------- scoring / conversions / containers ---------- */
  function score(s, p) {
    let pts = 0, bonus = 0;
    for (const id of p.minors) { const c = INFO[id]; if (c) pts += c.vp || 0; }
    for (const [id, D] of ownerDefs(p)) if (D.score) { const r = peek(p, id, o => D.score(s, p, o)) || {}; pts += r.pts || 0; bonus += r.bonus || 0; }
    return { pts, bonus };
  }
  function convertOptions(s, p, harvest) {
    const out = [];
    for (const [id, D] of ownerDefs(p)) if (D.convert) for (const o of peek(p, id, q => D.convert(s, p, harvest, q))) out.push(Object.assign({ card: id, nonFood: !o.food }, o));
    return out;
  }
  function applyConvert(s, p, o) { const D = DEFS[o.card]; if (D && D.applyConvert) D.applyConvert(s, p, o, st(p, o.card)); }
  function extraContainers(s, p) { const out = []; for (const [id, D] of ownerDefs(p)) if (D.containers) for (const c of peek(p, id, q => D.containers(s, p, q))) out.push(c); return out; }

  /* ---------- frame callbacks used by the engine ---------- */
  function ans(s, f, o) { const p = s.players[f.pid], D = DEFS[f.card]; if (D && D.fx && D.fx[f.fx]) D.fx[f.fx](s, p, f.data || {}, o); }
  function auto(s, f) { const p = s.players[f.pid], D = DEFS[f.card]; if (D && D.fx && D.fx[f.fx]) D.fx[f.fx](s, p, f.data || {}); }

  /* Brook (B056): the four action spaces above Fishing in its board column = Forest, Clay Pit, Reed Bank and the card on round space 1 (top of that column, board image 110) */
  const aboveFishing = s => { const r1 = s.roundCards && s.roundCards[1], q = r1 && s.spaces[r1]; return ['forest', 'clayPit', 'reedBank'].filter(id => s.spaces[id]).concat(q && q.revealed ? [r1] : []); };
  A.FR.stableFree = function (s, f) {
    const p = s.players[f.pid], cells = A.stableCells(p);
    if (!cells.length || p.stablesLeft <= 0) { s.stack.pop(); return; }
    return ask(s, p.id, 'stableFree', 'Build a stable (free)', cells.map(c => ({ id: 'cell:' + c, cell: c, label: 'Stable @' + c })));
  };
  A.ANS.stableFree = function (s, f, o) { const p = s.players[f.pid]; s.stack.pop(); p.stable[o.cell] = 1; p.stablesLeft--; log(s, p.name + ' builds a stable', p.id); };
  /* card action spaces: D.cspace = { name, who:'owner'|'all', can(s,p,owner), use(s,p,owner) } */
  function cardSpaces(s, p) {
    const out = [];
    for (const q of s.players) for (const [id, D] of ownerDefs(q)) {
      const cs = D.cspace; if (!cs) continue;
      if (cs.who === 'owner' && q.id !== p.id) continue;
      if ((s.cspOcc || {})[id] && s.cspOcc[id].length) continue;
      if (cs.can && !cs.can(s, p, q)) continue;
      out.push({ key: id, name: cs.name + (q.id !== p.id ? ' (' + q.name + ')' : '') });
    }
    return out;
  }
  function useCardSpace(s, pid, key) {
    const p = s.players[pid]; const owner = s.players.find(q => owned(q).includes(key)); const D = DEFS[key];
    D.cspace.use(s, p, owner);
  }
  const hooks = { cardSpaces, useCardSpace,
    on, mod, occPlayable, minorOptions, applyMinor, playOcc: FRplayOcc, playMinor: FRplayMinor, ansOcc, ansMinor, score, convertOptions, applyConvert,
    extraContainers, ans, auto, cardPlay: FRcardPlay
  };
  function attach(s) { s.cardHooks = hooks; return s; }
  function newGame(opts) {
    const o = Object.assign({}, opts, { settings: Object.assign({}, opts.settings, { cards: true }) });
    const V = o.settings.variants || {};
    const s = A.newGame(o); attach(s); s.handPick = o.handPick || null;
    const N = V.living === '5' ? 5 : V.living === '3' ? 3 : V.draft === 'ten' ? 10 : 7;
    deal(s, o.campaign, N);
    if (V.draft && V.draft !== 'ten' || V.draft === 'ten') startDraft(s, V.draft);
    else if (V.living === '3') s.stack.push({ t: 'livingStart', pi: 0, swaps: 0 });
    return s;
  }
  /* ---------- appendix p.8 variants: drafting / quick drafting / 10 choose 7 / living hand of cards ---------- */
  const DRAFT_TAKES = { full: [1, 1, 1, 1, 1, 1, 1], quick: [3, 2, 2], ten: [7] };
  function startDraft(s, kind) {
    const takes = DRAFT_TAKES[kind] || DRAFT_TAKES.full;
    for (const type of ['minor', 'occ']) {                       // occupations are drafted first (pushed last)
      const packs = s.players.map(p => { const c = p.hand[type].slice(); p.hand[type] = []; return c; });
      s.stack.push({ t: 'draft', type, packs, takes, ti: 0, pi: 0, left: -1, pass: kind !== 'ten' });
    }
  }
  A.FR.draft = function (s, f) {
    if (f.ti >= f.takes.length) { s.stack.pop(); return; }
    if (f.pi >= s.np) {                                          // everyone has taken: pass the rest to the left
      if (f.pass) f.packs = f.packs.map((_, i) => f.packs[(i - 1 + s.np) % s.np]);
      f.ti++; f.pi = 0; f.left = -1; return;
    }
    const pack = f.packs[f.pi];
    if (f.left < 0) f.left = Math.min(f.takes[f.ti], pack.length);
    if (f.left === 0 || !pack.length) { f.pi++; f.left = -1; return; }
    const p = s.players[f.pi];
    if (pack.length <= f.left && f.pass) { pack.splice(0).forEach(id => p.hand[f.type].push(id)); f.pi++; f.left = -1; return; }   // the last cards of a pack are kept
    return ask(s, p.id, 'draft', 'Draft: choose a ' + (f.type === 'occ' ? 'occupation' : 'minor improvement') + ' (' + f.left + ' left to take)',
      pack.map(id => ({ id: 'd:' + id, card: id, label: INFO[id].name })), { draftType: f.type });
  };
  A.ANS.draft = function (s, f, o) {
    const p = s.players[f.pi], pack = f.packs[f.pi]; pack.splice(pack.indexOf(o.card), 1); p.hand[f.type].push(o.card); f.left--;
    if (f.left <= 0) { f.pi++; f.left = -1; }
    log(s, p.name + ' drafts a card', p.id);
  };
  /* living hand: draw a card of either type after playing one; 3+3 start with up to six exchanges; harvest exchange for the 5+5 version */
  const canDraw = (s, t) => s.cardDeck[t] && s.cardDeck[t].length > 0;
  function livingDrawPush(s, p) { if (s.settings.variants && s.settings.variants.living && (canDraw(s, 'occ') || canDraw(s, 'minor'))) s.stack.push({ t: 'livingDraw', pid: p.id }); }
  A.FR.livingDraw = function (s, f) {
    const opts = ['occ', 'minor'].filter(t => canDraw(s, t));
    if (opts.length === 1) { const p = s.players[f.pid]; s.stack.pop(); p.hand[opts[0]].push(s.cardDeck[opts[0]].shift()); return; }
    if (!opts.length) { s.stack.pop(); return; }
    return ask(s, f.pid, 'livingDraw', 'Draw a new card: occupation or minor improvement?', opts.map(t => ({ id: 'draw:' + t, type: t, label: t === 'occ' ? 'Occupation' : 'Minor improvement' })));
  };
  A.ANS.livingDraw = function (s, f, o) { const p = s.players[f.pid]; s.stack.pop(); const c = s.cardDeck[o.type].shift(); p.hand[o.type].push(c); p.flags.drawn = (p.flags.drawn || []).concat([c]); log(s, p.name + ' draws a card', p.id); };
  A.FR.livingStart = function (s, f) {               // 3+3 start: each player may discard a card to draw one of the same type, up to six times
    if (f.pi >= s.np) { s.stack.pop(); return; }
    const p = s.players[f.pi];
    const opts = [{ id: 'done', label: 'Keep my hand' }];
    if (f.swaps < 6) for (const t of ['occ', 'minor']) if (canDraw(s, t)) p.hand[t].forEach(id => opts.push({ id: 'x:' + id, card: id, type: t, label: 'Exchange ' + INFO[id].name }));
    if (opts.length === 1) { f.pi++; f.swaps = 0; return; }
    return ask(s, p.id, 'livingSwap', 'Exchange a card (' + (6 - f.swaps) + ' exchanges left)', opts);
  };
  A.ANS.livingStart = function (s, f, o) {
    if (o.id === 'done') { f.pi++; f.swaps = 0; return; }
    const p = s.players[f.pi]; p.hand[o.type].splice(p.hand[o.type].indexOf(o.card), 1); s.cardDeck[o.type].push(o.card); p.hand[o.type].push(s.cardDeck[o.type].shift()); f.swaps++;
  };
  A.FR.livingHarvest = function (s, f) {              // 5+5 version: at the end of each harvest each player (clockwise from the starting player) may discard one card to draw a new one of either type
    if (f.k >= s.np) { s.stack.pop(); return; }
    const p = s.players[(s.start + f.k) % s.np];
    if (f.stage === 1) { const opts = ['occ', 'minor'].filter(t => canDraw(s, t)); if (!opts.length) { f.k++; f.stage = 0; return; }
      return ask(s, p.id, 'livingHarvestDraw', 'Draw a new card: occupation or minor improvement?', opts.map(t => ({ id: 'draw:' + t, type: t, label: t === 'occ' ? 'Occupation' : 'Minor improvement' }))); }
    const opts = [{ id: 'none', label: 'Keep my hand' }];
    if (canDraw(s, 'occ') || canDraw(s, 'minor')) ['occ', 'minor'].forEach(t => p.hand[t].forEach(id => opts.push({ id: 'x:' + id, card: id, type: t, label: 'Discard ' + INFO[id].name })));
    if (opts.length === 1) { f.k++; return; }
    return ask(s, p.id, 'livingHarvest', 'Harvest: discard one card to draw a new one?', opts);
  };
  A.ANS.livingHarvest = function (s, f, o) {
    if (f.stage === 1) { const p = s.players[(s.start + f.k) % s.np]; const c = s.cardDeck[o.type].shift(); p.hand[o.type].push(c); f.k++; f.stage = 0; return; }
    if (o.id === 'none') { f.k++; return; }
    const p = s.players[(s.start + f.k) % s.np]; p.hand[o.type].splice(p.hand[o.type].indexOf(o.card), 1); s.cardDeck[o.type].push(o.card); f.stage = 1;
  };
  /* ---------- solo campaign (appendix p.10) ---------- */
  const CAMP_GOALS = [50, 55, 59, 62, 64, 65, 66, 67];
  const campGoal = n => n <= 8 ? CAMP_GOALS[n - 1] : 67 + (n - 8);          // after the 8th game the goal keeps rising 1 point per game
  /* multiplayer campaign (appendix p.10): 3 games, campaign points by rank */
  const MP_POINTS = { 4: [[7, 5, 4, 3], [8, 5, 3, 2], [9, 6, 3, 1]], 3: [[7, 5, 3], [8, 5, 2], [9, 5, 1]], 2: [[1, 0], [2, 0], [3, 0]] };
  function mpPoints(np, game, rows) {     // rows: score rows (with total/tiebreak); players tied on score+tiebreak share the better rank
    const tbl = (MP_POINTS[np] || MP_POINTS[2])[Math.min(game, 3) - 1]; const ord = rows.map((r, i) => i).sort((a, b) => rows[b].total - rows[a].total || rows[b].tiebreak - rows[a].tiebreak);
    const pts = new Array(np).fill(0); ord.forEach((pid, k) => { let r = k; while (r > 0 && rows[ord[r - 1]].total === rows[pid].total && rows[ord[r - 1]].tiebreak === rows[pid].tiebreak) r--; pts[pid] = tbl[r] || 0; });
    const lastR = rows[ord[np - 1]]; return { pts, order: ord, winner: ord[0], lasts: ord.filter(i => rows[i].total === lastR.total && rows[i].tiebreak === lastR.tiebreak) };
  }
  const campFood = (score, goal) => Math.max(0, Math.floor((score - goal) / 2)); // 1 food per 2 points above the previous goal, rounded down
  const api = { mpPoints, campGoal, campFood, occPlayable, aboveFishing, def, DEFS, INFO, hooks, attach, newGame, deal, st, owned, order, give, sched, nextRounds, roundsLeft, AUTO, ASK, YN, accSpaces, isAcc, WOOD_SP, goodsStr, grainFields, vegFields, unusedCount, prereqOk, canPay, payAll, mod, on, A };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.AgricolaCards = api;
})(typeof self !== 'undefined' ? self : this);
