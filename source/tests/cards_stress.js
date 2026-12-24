const A=require('/home/claude/work/src/engine.js');const C=require('/home/claude/work/src/cards.js');
require('/home/claude/work/src/cards_minor_fx.js');
try{require('/home/claude/work/src/cards_occ_fx.js')}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e}
const played={};let bad=0,over=0,err={};
function playOne(np,seed){
  const s=C.newGame({players:Array.from({length:np},(_,i)=>({name:'P'+i})),seed,settings:{notices:false}});
  A.run(s);let steps=0;
  while(s.pending&&!s.over&&steps++<20000){
    const o=s.pending.options;let cand=o.map((x,i)=>i);
    const pref=cand.filter(i=>/^(minor:|occ:|yes)/.test(o[i].id)); if(pref.length&&Math.random()<0.9)cand=pref;
    else{const nf=cand.filter(i=>!o[i].free);if(nf.length)cand=nf;}
    if(s.pending.kind==='fence')cand=cand.slice(0,60);
    A.choose(s,cand[Math.floor(Math.random()*cand.length)]);
  }
  s.players.forEach(p=>p.minors.concat(p.occs).forEach(id=>played[id]=(played[id]||0)+1));
  return s;
}
const N=+process.argv[2]||40;
for(const np of [1,2,3,4,5,6])for(let g=0;g<N;g++){
  try{const s=playOne(np,5000+g*13+np);if(s.over)over++;else{bad++;console.log('stuck',np,g,s.round,s.phase,s.pending&&s.pending.kind)}}
  catch(e){bad++;const k=e.stack.split('\n').slice(0,2).join('|');err[k]=(err[k]||0)+1}
}
console.log('over',over,'bad',bad);for(const k in err)console.log(err[k],k);
const ids=Object.keys(C.INFO);console.log('never played:',ids.filter(i=>C.DEFS[i]&&!played[i]).join(' '));
console.log('no def:',ids.filter(i=>!C.DEFS[i]).length);
