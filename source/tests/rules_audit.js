const E=require('../src/engine.js');
function mk(res){const s=E.newGame({players:[{name:'a'},{name:'b'}],seed:7,settings:{notices:false}});for(const p of s.players)Object.assign(p,res||{});E.run(s);return s;}
function take(s,space){const i=s.pending.options.findIndex(o=>o.space===space||o.id==='place:'+space);if(i<0)throw new Error('no '+space+' in '+s.pending.options.map(o=>o.id));E.choose(s,i);}
let fails=0;const ok=(c,m)=>{if(!c){console.log('FAIL',m);fails++}else console.log('ok',m)};
// 1 farm expansion: costs
let s=mk({wood:10,reed:4});let p=s.players[s.pending.pid];
take(s,'farmExpansion');console.log(s.pending.prompt,s.pending.options.map(o=>o.label));
let o=s.pending.options;ok(o.some(x=>x.kind==='room'),'room option');ok(o.some(x=>x.kind==='stable'),'stable option');
const ro=o.find(x=>x.kind==='room');E.choose(s,o.indexOf(ro));ok(p.wood===5&&p.reed===2,'room costs 5 wood 2 reed (wood '+p.wood+' reed '+p.reed+')');
console.log(s.pending&&s.pending.options.map(o=>o.label));
const st=s.pending.options.find(x=>x.kind==='stable');E.choose(s,s.pending.options.indexOf(st));ok(p.wood===3,'stable 2 wood after room (any order) wood '+p.wood);

function mk2(res,tweak){const s=E.newGame({players:[{name:'a'},{name:'b'}],seed:7,settings:{notices:false}});for(const p of s.players)Object.assign(p,res||{});for(const id in s.spaces)if(s.spaces[id].round)s.spaces[id].revealed=true;if(tweak)tweak(s);E.run(s);return s;}
const ids=s=>s.pending.options.map(o=>o.id+'|'+o.label);
// renovation (wood->clay): 1 clay per room + 1 reed
s=mk2({clay:5,reed:3});p=s.players[s.pending.pid];
const rsp=Object.keys(s.spaces).filter(k=>/redevelop|renov/i.test(k+s.spaces[k].name));console.log('reno spaces',rsp);
for(const k of rsp){s=mk2({clay:5,reed:3});p=s.players[s.pending.pid];try{take(s,k);console.log(k,'->',s.pending.prompt,s.pending.options.map(o=>o.label));const i=s.pending.options.findIndex(o=>/reno/i.test(o.label+o.id));if(i>=0){E.choose(s,i);ok(p.clay===3&&p.reed===2&&p.house==='clay','renovate 2 rooms: 2 clay+1 reed (clay '+p.clay+' reed '+p.reed+' '+p.house+')');}}catch(e){console.log(k,e.message.slice(0,80))}}
// wish for children
for(const k of Object.keys(s.spaces).filter(k=>/wish|children/i.test(k+s.spaces[k].name))){const s2=mk2({wood:9,reed:5});const q=s2.players[s2.pending.pid];try{take(s2,k);console.log(k,s2.pending&&s2.pending.prompt,s2.pending&&s2.pending.options.map(o=>o.label),'people',q.people)}catch(e){console.log(k,e.message.slice(0,60))}}
console.log('fails',fails);
{const s3=mk2({clay:5,reed:3});const q=s3.players[s3.pending.pid];take(s3,'houseRedev');ok(q.house==='clay'&&q.clay===3&&q.reed===2,'HouseRedev auto-renovates 2 rooms: clay '+q.clay+' reed '+q.reed+' '+q.house);
 // then second renovation clay->stone
 const s4=mk2({stone:5,reed:3,clay:0},s=>{for(const p of s.players)p.house='clay'});const r=s4.players[s4.pending.pid];take(s4,'houseRedev');ok(r.house==='stone'&&r.stone===3&&r.reed===2,'clay->stone: 1 stone per room + 1 reed');
 const s5=mk2({clay:5,reed:3},s=>{for(const p of s.players)p.house='stone'});console.log('stone house cannot renovate: houseRedev offered?',s5.pending.options.some(o=>o.space==='houseRedev'));}
console.log('fails',fails);
{const s6=mk2({wood:12});const q=s6.players[s6.pending.pid];take(s6,'fencing');console.log('FENCE',s6.pending.prompt,s6.pending.options.slice(0,6).map(o=>o.label),s6.pending.options.length);
 const o=s6.pending.options.find(x=>/pasture/i.test(x.kind||x.label));if(o){E.choose(s6,s6.pending.options.indexOf(o));console.log('after1',q.wood,q.fencesLeft,s6.pending&&s6.pending.options.slice(0,5).map(o=>o.label));}}
// harvest: field phase, feeding, breeding
{const s=mk2({});const [a,b]=s.players;
 a.fields={7:{crop:'grain',n:3},8:{crop:'veg',n:2}};a.cells[7]=2;a.cells[8]=2;a.grain=0;a.veg=0;a.food=9;
 a.animals={sheep:2,boar:0,cattle:0};b.animals={sheep:1,boar:0,cattle:0};b.food=0;
 s.pending=null;E.push(s,{t:'harvest',step:0,pi:0});s.phase='afterHarvest';E.run(s);
 let n=0;while(s.pending&&n++<50&&s.stack.some(f=>f.t==='harvest')){const o=s.pending.options;console.log('pend',s.pending.kind,s.pending.prompt,o.map(x=>x.label).join(' / '));E.choose(s,o.length-1);}
 ok(a.grain===1&&a.veg===1,'field phase takes exactly 1 crop per field (grain '+a.grain+' veg '+a.veg+')');
 ok(a.fields[7].n===2&&a.fields[8].n===1,'fields keep remainder');
 console.log('food a',a.food,'sheep a',a.animals.sheep,'b beg',b.begging);
}
console.log('fails',fails);
