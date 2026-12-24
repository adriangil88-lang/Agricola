'use strict';
/* Mutación de LITERALES de texto (ids de casilla, recursos, animales, tipos de casa, ganchos) en las definiciones de cartas, contra el oráculo 28.
   Complementa al oráculo 26 (operadores/constantes/sentencias). Uso: node tests/oracle28_strmut.js [archivo,...]  → informe de supervivientes. */
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const GROUPS = [
  ['forest', 'clayPit', 'reedBank', 'fishing', 'grainSeeds', 'farmland', 'dayLaborer', 'meetingPlace', 'lessons1', 'westQuarry', 'eastQuarry', 'sheepMarket', 'pigMarket', 'cattleMarket', 'houseRedev', 'farmRedev', 'fencing', 'vegSeeds', 'cultivation', 'grainUtil', 'basicWish', 'urgentWish', 'modestWish', 'houseBuilding', 'travelPl5', 'copse5', 'riverbank', 'hollow5', 'lessons5a', 'lessons5b', 'resMarket3', 'travelingPlayers', 'hollow', 'grove', 'grove5', 'farmSupplies', 'animalMarket', 'corral'],
  ['wood', 'clay', 'reed', 'stone', 'grain', 'veg', 'food'], ['sheep', 'boar', 'cattle'], ['wood', 'clay', 'stone'],
  ['useSpace', 'roundStart', 'fieldPhase', 'harvestStart', 'returnHome', 'workEnd', 'buildDone', 'renovated', 'improvementBuilt', 'fenced', 'plowed', 'beforePlace', 'beforeOcc', 'familyGrew', 'baked', 'animalMarket', 'foodPaidLessons']];
const files = (process.argv[2] || 'cards_minor_fx.js,cards_occ_fx.js').split(',');
const mut = []; for (const f of files) { const src = fs.readFileSync(path.join(ROOT, 'src', f), 'utf8'); const L = src.split('\n'); let off = 0; L.forEach((line, i) => { const t = line.trim(); if (!t.startsWith('//')) { const re = /'([A-Za-z0-9]+)'/g; let m; while ((m = re.exec(line))) { const g = GROUPS.find(G => G.includes(m[1])); if (g) { const alts = g.filter(x => x !== m[1]); mut.push({ f, pos: off + m.index, len: m[0].length, from: m[1], to: alts[(m.index + i) % alts.length], line: i + 1 }); } } } off += line.length + 1; }); }
let dead = 0; const surv = [];
const tmpDir = path.join(ROOT, 'tests'); let n = 0;
const orig = {}; for (const f of files) orig[f] = fs.readFileSync(path.join(ROOT, 'src', f), 'utf8');
const bak = {}; 
const work = '/tmp/strmut'; cp.execSync('rm -rf ' + work + ' && mkdir -p ' + work + ' && cp -r ' + ROOT + '/src ' + ROOT + '/tests ' + ROOT + '/web ' + work + '/ 2>/dev/null; true');
for (const m of mut) { n++; const src = orig[m.f]; const out = src.slice(0, m.pos) + "'" + m.to + "'" + src.slice(m.pos + m.len); fs.writeFileSync(path.join(work, 'src', m.f), out); const r = cp.spawnSync('node', ['tests/oracle28.js'], { cwd: work, encoding: 'utf8', timeout: 60000 }); const bad = r.status !== 0 || /VIOLACIONES: [1-9]/.test(r.stdout + r.stderr); if (bad) dead++; else surv.push(m); }
console.log(`MUTANTES DE LITERAL: ${mut.length} · muertos ${dead} · supervivientes ${surv.length}`); for (const m of surv) console.log('  SUPERVIVIENTE', m.f + ':' + m.line, m.from + ' → ' + m.to);
