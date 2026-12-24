const A=require('/home/claude/work/src/engine.js');const C=require('/home/claude/work/src/cards.js');
require('/home/claude/work/src/cards_minor_fx.js');require('/home/claude/work/src/cards_occ_fx.js');
const only=process.argv[2];const ids=Object.keys(C.DEFS).filter(i=>!only||only.split(',').includes(i));
let bad=0,eff={};
for(const id of ids){
  for(const np of [2,5]){
    try{
      const s=C.newGame({players:Array.from({length:np},(_,i)=>({name:'P'+i})),seed:777+np,settings:{notices:false}});
      const p=s.players[0];const info=C.INFO[id];
      (info.kind==='minor'?p.minors:p.occs).push(id); if(info.kind==='occ')p.occCount++;
      const D=C.DEFS[id]; A.run(s); if(D.onPlay)D.onPlay(s,p); A.run(s);
      let steps=0,yes=0;
      while(s.pending&&!s.over&&steps++<6000){
        const o=s.pending.options;let cand=o.map((x,i)=>i);
        const pref=cand.filter(i=>/^(minor:|occ:|yes)/.test(o[i].id)||(s.pending.kind==='cardAsk'&&o[i].id!=='no')); if(pref.length&&Math.random()<0.9)cand=pref; else{const nf=cand.filter(i=>!o[i].free);if(nf.length)cand=nf;}
        if(s.pending.kind==='fence')cand=cand.slice(0,40);
        if(s.pending.kind==='cardAsk')yes++;
        A.choose(s,cand[Math.floor(Math.random()*cand.length)]);
      }
      eff[id]=(eff[id]||0)+yes;
      if(!s.over){bad++;console.log('STUCK',id,np,s.round,s.phase,s.pending&&s.pending.kind)}
    }catch(e){bad++;console.log('ERR',id,np,e.stack.split('\n').slice(0,3).join(' | '))}
  }
}
console.log('done cards',ids.length,'bad',bad);
console.log('never asked/triggered AUTO-less:',ids.filter(i=>!eff[i]).length);
