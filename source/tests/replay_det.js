const E=require('../src/engine.js'),C=require('../src/cards.js');require('../src/cards_minor_fx.js');require('../src/cards_occ_fx.js');
const AI=require('../src/ai.js');const W=require('../ai/weights_state.json');
let bad=0;for(let sd=1;sd<=12;sd++){const np=1+sd%6,cards=sd%3!==0,vt=np<=4&&sd%2==0;
 const mk=()=>{const s=(cards?C:E).newGame({players:Array.from({length:np},(_,i)=>({name:'P'+i})),seed:sd*977,variantTile:vt,settings:{notices:true,cards}});E.run(s);return s};
 const s=mk(),h=[],r=AI.mulberry(sd);while(s.pending&&!s.over){const i=AI.decide(s,W.w,'medium',r).i;h.push(i);E.choose(s,i);}
 const t=mk();for(const i of h)E.choose(t,i);
 const a=JSON.stringify(E.score(s,0)),b=JSON.stringify(E.score(t,0));if(a!==b||!t.over){bad++;console.log('DIFF',sd)}}
console.log('replay mismatches',bad);
