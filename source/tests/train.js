const fs=require('fs');
const A=require('/home/claude/work/src/engine.js');const C=require('/home/claude/work/src/cards.js');
require('/home/claude/work/src/cards_minor_fx.js');require('/home/claude/work/src/cards_occ_fx.js');
const AI=require('/home/claude/work/src/ai.js');
const F='/home/claude/work/ai/weights_state.json';
let st={games:0,w:Array.from(AI.newWeights()),snap:{}};
if(fs.existsSync(F))st=JSON.parse(fs.readFileSync(F));
const w=Float64Array.from(st.w);
const SNAP={easy:100,medium:500,hard:1500};
const stopAt=+process.argv[2]||1e9; const tEnd=Date.now()+(+process.argv[3]||1e9)*1000;
const NPS=[2,3,4,2,3,4,5,1,6];
let log=0;
while(st.games<stopAt&&Date.now()<tEnd){
  const np=NPS[st.games%NPS.length]; const seed=100000+st.games;
  const lv={temp:0.15,eps:0.10};
  const r=AI.playGame(np,seed,Array(np).fill(w),Array(np).fill(lv));
  const lr=Math.max(0.02,0.15*Math.pow(0.998,st.games));
  AI.trainStep(w,r.traj,r.scores,lr); st.games++;
  for(const k in SNAP) if(st.games===SNAP[k]) st.snap[k]=Array.from(w);
  if(st.games%10===0){st.w=Array.from(w);fs.writeFileSync(F,JSON.stringify(st));console.log('games',st.games,'np',np,'scores',r.scores.join(','))}
}
st.w=Array.from(w);fs.writeFileSync(F,JSON.stringify(st));console.log('saved',st.games);
