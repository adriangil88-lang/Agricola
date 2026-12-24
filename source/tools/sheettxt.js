const C=require('../src/cards.js');const [deck,k]=[process.argv[2],+process.argv[3]];
const L=Object.values(C.INFO).filter(x=>deck==='minor'?x.kind==='minor':x.deck===deck).sort((a,b)=>(a.i??a.idx)-(b.i??b.idx));
L.slice(k*9,k*9+9).forEach((x,j)=>console.log((j+1)+'. '+x.id+' '+x.name+' | '+(x.pre?JSON.stringify(x.pre)+' ':'')+(x.cost?JSON.stringify(x.cost)+' ':'')+(x.vp!=null?'vp'+x.vp+' ':'')+'| '+x.text));
