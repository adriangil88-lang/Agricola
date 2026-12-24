const A=require('../src/engine.js');const C=require('../src/cards.js');require('../src/cards_minor_fx.js');require('../src/cards_occ_fx.js');
const AI=require('../src/ai.js');const d=require('../ai/weights_state.json');
const W={easy:d.snap.easy,medium:d.snap.medium,hard:d.snap.hard,fresh:AI.newWeights()};
const N=+process.argv[2]||12;const res={};
for(const [a,b] of [['hard','easy'],['hard','medium'],['medium','easy'],['hard','fresh']]){let wa=0,sa=0,sb=0;
 for(let g=0;g<N;g++){const swap=g%2;const L=swap?[b,a]:[a,b];const r=AI.playGame(2,500+g,L.map(k=>W[k]),L);const ia=swap?1:0;sa+=r.scores[ia];sb+=r.scores[1-ia];if(r.scores[ia]>r.scores[1-ia])wa++;}
 console.log(a,'vs',b,'wins',wa+'/'+N,'avg',(sa/N).toFixed(1),(sb/N).toFixed(1));}
