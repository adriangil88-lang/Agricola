const A=require('/home/claude/work/src/engine.js');const C=require('/home/claude/work/src/cards.js');
require('/home/claude/work/src/cards_minor_fx.js');require('/home/claude/work/src/cards_occ_fx.js');
const AI=require('/home/claude/work/src/ai.js');
const np=+process.argv[2]||3;const w=AI.newWeights();
const t0=Date.now();
const r=AI.playGame(np,42,Array(np).fill(w),Array(np).fill('hard'));
console.log('np',np,'time',(Date.now()-t0),'ms steps',r.steps,'over',r.s.over,'scores',r.scores.join(','));
