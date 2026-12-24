// self-play learning of the card values used for drafting / living hand decisions (ai/cardvals.json)
const fs=require('fs');const A=require('../src/engine.js');const C=require('../src/cards.js');
require('../src/cards_minor_fx.js');require('../src/cards_occ_fx.js');const AI=require('../src/ai.js');
const F=__dirname+'/../ai/cardvals.json';const W=JSON.parse(fs.readFileSync(__dirname+'/../ai/weights_state.json'));
const w=Float64Array.from(W.w);
let st={games:0,cv:{}};if(fs.existsSync(F))st=JSON.parse(fs.readFileSync(F));AI.setCV(st.cv);
const stop=+process.argv[2]||200,tEnd=Date.now()+(+process.argv[3]||1e9)*1000;
const VS=[{draft:'full'},{draft:'quick'},{draft:'ten'},{living:'5'},{living:'3'}];
while(st.games<stop&&Date.now()<tEnd){
  const np=[2,3,4,2][st.games%4],v=VS[st.games%VS.length];
  const lv={temp:0.15,eps:0.15};
  const lr=Math.max(0.02,0.2*Math.pow(0.995,st.games));
  AI.playGame(np,500000+st.games,Array(np).fill(w),Array(np).fill(lv),{variants:v,cvLr:lr});
  st.games++;st.cv=AI.getCV();
  if(st.games%10===0){fs.writeFileSync(F,JSON.stringify(st));console.log('games',st.games)}
}
st.cv=AI.getCV();fs.writeFileSync(F,JSON.stringify(st));console.log('saved',st.games,Object.keys(st.cv).length);
