const AI=require('../src/ai.js');require('../src/cards_minor_fx.js');require('../src/cards_occ_fx.js');const d=require('../ai/weights_state.json');
const W={final:d.w,hard1500:d.snap.hard,medium:d.snap.medium,easy:d.snap.easy};const N=+process.argv[2]||12;
for(const [a,b,la,lb] of [['final','hard1500','hard','hard'],['final','medium','hard','medium'],['hard1500','medium','hard','medium'],['medium','easy','medium','easy'],['final','easy','hard','easy']]){let wa=0,sa=0,sb=0;
 for(let g=0;g<N;g++){const sw=g%2;const Wl=sw?[W[b],W[a]]:[W[a],W[b]],L=sw?[lb,la]:[la,lb];const r=AI.playGame(2,900+g,Wl,L);const ia=sw?1:0;sa+=r.scores[ia];sb+=r.scores[1-ia];if(r.scores[ia]>r.scores[1-ia])wa++;}
 console.log(a+'('+la+') vs '+b+'('+lb+') wins',wa+'/'+N,'avg',(sa/N).toFixed(1),(sb/N).toFixed(1));}
