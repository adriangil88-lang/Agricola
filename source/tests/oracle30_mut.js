'use strict';
/* Pruebas de mutación del ORÁCULO 30: cada mutante rompe una regla del motor (copia temporal) y oracle30 debe dar violaciones. */
const fs = require('fs'), path = require('path'), cp = require('child_process');
const src = fs.readFileSync(path.resolve(__dirname, '../src/engine.js'), 'utf8');
const M = [
  ['grano 3→2 al sembrar', /grain: ?3/, null],
];
// mutantes por sustitución de texto exacto: [nombre, buscar, sustituir]
const L = [
  ['hortaliza sembrada 2→3', "crop: 'veg', n: 2", "crop: 'veg', n: 3"],
  ['necesidad adulto 2→3', "const adult = s.np === 1 ? 3 : 2", "const adult = s.np === 1 ? 3 : 3"],
  ['recién nacido 1→2', "+ p.newborn * 1;", "+ p.newborn * 2;"],
  ['cosecha no resta', "fd.n -= take;", "fd.n -= 0;"],
  ['Jornalero +2→+3', "dayLaborer", "dayLaborer"],
  ['Pozo sin bonificación', "well", "well"],
  ['cría sin comprobar cabida', "if (canHold(s, p, t)) { p.animals[a]++;", "if (true) { p.animals[a]++;"],
  ['mendigar no vacía comida', "p.begging += miss; p.food = 0; log(s, p.name + ' begs for ' + miss + ' food', p.id); s.stack.pop();\n  };", "p.begging += miss; log(s, p.name + ' begs for ' + miss + ' food', p.id); s.stack.pop();\n  };"],
  ['Hogar hortaliza 3→2', '"hearth1":', '"hearth1":'],
];
function run(name, a, b) {
  if (!src.includes(a)) return { name, skip: true };
  const dir = fs.mkdtempSync('/tmp/o30m_'); fs.mkdirSync(dir + '/src'); fs.writeFileSync(dir + '/src/engine.js', src.replace(a, b));
  const r = cp.spawnSync('node', [path.resolve(__dirname, 'oracle30.js'), '60', '777'], { env: { ...process.env, ENGINE: dir + '/src/engine.js' }, encoding: 'utf8', timeout: 280000 });
  fs.rmSync(dir, { recursive: true, force: true });
  return { name, killed: /VIOLACIONES/.test(r.stdout) || r.status !== 0 };
}
module.exports = { run, src };
if (require.main === module) { const list = JSON.parse(fs.readFileSync(process.argv[2] || path.resolve(__dirname, 'oracle30_muts.json'), 'utf8')); let k = 0, n = 0; for (const [name, a, b] of list) { const r = run(name, a, b); if (r.skip) { console.log('SIN SITIO', name); continue; } n++; if (r.killed) k++; console.log(r.killed ? 'MUERTO ' : 'VIVO   ', name); } console.log(`MUTANTES ${n} · muertos ${k} · vivos ${n - k}`); process.exit(k === n ? 0 : 1); }
