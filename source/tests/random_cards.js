const A=require("/home/claude/work/src/engine.js");const C=require('/home/claude/work/src/cards.js');require('/home/claude/work/src/cards_minor_fx.js');
function playOne(np,seed){
  const s=C.newGame({players:Array.from({length:np},(_,i)=>({name:'P'+i})),seed,settings:{notices:false}});
  A.run(s); let steps=0;
  while(s.pending && !s.over && steps++<20000){
    const o=s.pending.options; 
    // bias: avoid 'free' conversions at placement unless nothing else
    let cand=o.map((x,i)=>i); const nonfree=cand.filter(i=>!o[i].free); if(nonfree.length) cand=nonfree;
    const pickable = s.pending.kind==='fence'? cand.slice(0,Math.min(cand.length,60)):cand;
    const i=pickable[Math.floor(Math.random()*pickable.length)];
    A.choose(s,i);
  }
  return {s,steps};
}
let bad=0,over=0;
for(const np of [1,2,3,4,5,6]) for(let g=0;g<30;g++){
  try{ const {s,steps}=playOne(np,1000+g*7+np); if(s.over){over++; const r=s.result; if(g===0)console.log(np+'p ok rounds',s.round,'scores',r.rows.map(x=>x.total).join(','),'steps',steps);} else {bad++; console.log('stuck',np,g,s.round,s.phase,s.pending&&s.pending.kind,steps)} }
  catch(e){bad++; console.log('ERR',np,g,e.stack.split('\n').slice(0,3).join(' | '))}
}
console.log('finished',over,'bad',bad);
