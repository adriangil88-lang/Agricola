'use strict';
/* Mutación del oráculo 32: cada mutante rompe UNA regla en una copia del motor; el oráculo debe fallar (exit≠0). Uso: node tests/oracle32_mut.js [estados] */
const fs = require('fs'), cp = require('child_process'), path = require('path');
const SRC = fs.readFileSync(path.resolve(__dirname, '../src/engine.js'), 'utf8'); const N = process.argv[2] || '250';
const M = [
  ['room-reed-1', "{ [m]: 5, reed: 2 }", "{ [m]: 5, reed: 1 }"],
  ['room-mat-4', "{ [m]: 5, reed: 2 }", "{ [m]: 4, reed: 2 }"],
  ['sidejob-stable-2', "p.wood -= 1; p.stable[o.cell] = 1;", "p.wood -= 2; p.stable[o.cell] = 1;"],
  ['sidejob-stable-0', "p.wood -= 1; p.stable[o.cell] = 1;", "p.wood -= 0; p.stable[o.cell] = 1;"],
  ['daylaborer-3', "case 'dayLaborer': p.food += 2;", "case 'dayLaborer': p.food += 3;"],
  ['grainseeds-2', "case 'grainSeeds': p.grain += 1;", "case 'grainSeeds': p.grain += 2;"],
  ['link-no-bloquea', "if (sp.link) s.spaces[sp.link].blocked = true;", "if (sp.link) s.spaces[sp.link].blocked = false;"],
  ['sow-grain-2', "p.fields[fl] = { crop: 'grain', n: 3 }", "p.fields[fl] = { crop: 'grain', n: 2 }"],
  ['sow-veg-3', "p.fields[fl] = { crop: 'veg', n: 2 }", "p.fields[fl] = { crop: 'veg', n: 3 }"],
  ['sow-no-paga', "p.grain--; p.fields[fl]", "p.fields[fl]"],
  ['reno-reed-0', "const base = { reed: 1, [m]: n }", "const base = { reed: 0, [m]: n }"],
  ['reno-reed-2', "const base = { reed: 1, [m]: n }", "const base = { reed: 2, [m]: n }"],
  ['fencing-gratis', "p.fencesLeft -= plan.edges.length;", "p.fencesLeft -= plan.edges.length; p.wood += 1;"],
  ['newborn-no-colocado', "p.people++; p.placed++; p.homePeople++;", "p.people++; p.homePeople++;"],
  ['meeting-no-inicial', "s.start = p.id; log(s, p.name + ' becomes starting player', p.id); break;", "log(s, p.name + ' becomes starting player', p.id); break;"],
];
let killed = 0; const surv = [];
for (const [id, a, b] of M) {
  if (!SRC.includes(a)) { console.log('MUTANTE NO APLICA', id); surv.push(id + '(no aplica)'); continue; }
  const tmp = path.resolve(__dirname, '../src/_o32_' + id + '.js'); fs.writeFileSync(tmp, SRC.replace(a, b));
  const r = cp.spawnSync('node', [path.resolve(__dirname, 'oracle32.js'), N, '7'], { env: { ...process.env, ENGINE: tmp }, encoding: 'utf8' });
  fs.unlinkSync(tmp);
  const dead = r.status !== 0; if (dead) killed++; else surv.push(id);
  console.log((dead ? 'MUERTO   ' : 'SOBREVIVE') + ' ' + id + (dead ? '  ← ' + ((r.stdout.match(/VIOLACIÓN (\S+)/) || [])[1] || r.stderr.slice(0, 80)) : ''));
}
console.log(`${killed}/${M.length} mutantes muertos` + (surv.length ? '; sobreviven: ' + surv.join(', ') : ''));
process.exit(surv.length ? 1 : 0);
