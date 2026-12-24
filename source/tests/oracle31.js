'use strict';
/* ORÁCULO 31 — MATRIZ DE TRAZABILIDAD reglamento → regla del motor → quién la vigila.
   Método distinto de 1-30: no mira el comportamiento del motor sino la COBERTURA DE LAS PRUEBAS frente al TEXTO del reglamento.
   1) Extrae TODAS las frases del reglamento (mod/img/007.clean.txt = reglamento base, 010.txt = 5-6 jugadores) y las clasifica:
      · «átomo»: la frase la reclama una regla de tests/oracle31_atoms.json (cada átomo lleva un MUTANTE que rompe esa regla en una copia del motor);
      · «sin efecto en reglas»: lista IGNORE de este fichero (componentes, preparación de piezas físicas, ejemplos, créditos, texto de ambientación);
      · «sin clasificar»: frase normativa que nadie reclama → se imprime y la prueba FALLA (hay una frase sin vigilar ni justificar).
   2) Para cada átomo con mutante, aplica el mutante y ejecuta la batería rápida de oráculos; el átomo está VIGILADO si al menos una prueba falla.
      Si ninguna falla, la frase está SIN VIGILAR (hueco real de la batería). Un mutante cuyo texto ya no existe en el motor se avisa como «SIN SITIO».
   Informe: frases totales, por clase, átomos vigilados (y por qué oráculo), átomos sin vigilar, átomos sin mutante (con motivo).
   Uso: node tests/oracle31.js [--sent] (solo clasificación de frases)   node tests/oracle31.js --run (clasificación + mutación)   ONLY=<id átomo> */
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const atoms = JSON.parse(fs.readFileSync(path.join(__dirname, 'oracle31_atoms.json'), 'utf8'));
const ign = JSON.parse(fs.readFileSync(path.join(__dirname, 'oracle31_ignore.json'), 'utf8'));
function sents(f) { const t = fs.readFileSync(f, 'utf8').replace(/\r/g, '').replace(/-\n/g, '').replace(/\n(?=[a-z(,])/g, ' ').replace(/[ \t]+/g, ' ');
  return t.split(/(?<=[.!?:])\s+(?=[A-Z“"(•])|\n+/).map(x => x.trim()).filter(x => x.length > 25); }
const SRC = [['007', 'mod/img/007.clean.txt'], ['010', 'mod/img/010.txt']];
const all = []; for (const [t, f] of SRC) sents(path.join(ROOT, f)).forEach((x, i) => all.push({ doc: t, i, x }));
const lc = s => s.toLowerCase();
const cls = { atomo: 0, ignorada: 0, sinclasificar: 0 }; const orphans = []; const byAtom = {};
const IG = ign.patterns.map(p => new RegExp(p, 'i'));
for (const s of all) {
  const a = atoms.filter(a => a.claims.some(c => lc(s.x).includes(lc(c))));
  if (a.length) { cls.atomo++; a.forEach(z => (byAtom[z.id] = byAtom[z.id] || []).push(s.doc + '#' + s.i)); continue; }
  if (IG.some(r => r.test(s.x)) || s.x.length < 40 || !/[a-z]{3,} [a-z]{3,} [a-z]{3,}/.test(s.x) || !/\b(you|your|player|players|must|may|can|each|every)\b/i.test(s.x) && !/\d/.test(s.x)) { cls.ignorada++; continue; }
  cls.sinclasificar++; orphans.push(s);
}
console.log(`FRASES ${all.length}: reclamadas por átomos ${cls.atomo} · sin efecto en reglas ${cls.ignorada} · SIN CLASIFICAR ${cls.sinclasificar}`);
const dead = atoms.filter(a => !byAtom[a.id]); if (dead.length) console.log('ÁTOMOS QUE NO RECLAMAN NINGUNA FRASE:', dead.map(a => a.id).join(' '));
if (orphans.length) { console.log('--- frases normativas sin clasificar ---'); orphans.forEach(s => console.log(s.doc + '#' + s.i + ' ' + s.x.slice(0, 200))); }
if (!process.argv.includes('--run')) process.exit(orphans.length || dead.length ? 1 : 0);
// ---- mutación
const SUITE = [['oracle31_probes.js', ''], ['oracle3.js', ''], ['oracle4.js', ''], ['oracle5.js', ''], ['oracle9.js', '200 3'], ['oracle10.js', '20'], ['oracle11.js', '30'], ['oracle12.js', '20'], ['oracle13.js', ''], ['oracle25.js', '6'], ['oracle28.js', ''], ['oracle29.js', ''], ['oracle30.js', '60'], ['audit12.js', ''], ['rules_audit.js', ''], ['oracle_units.js', ''], ['oracle2.js', ''], ['oracle.js', ''], ['oracle6.js', '']];
const SLOW = [['oracle16.js', ''], ['oracle17.js', ''], ['oracle18.js', '']];
const failed = r => r.status !== 0 || /VIOLACI[OÓ]N|violaciones [1-9]|fails [1-9]|FALL|Error:/.test(r.out) && !/SIN VIOLACIONES|violaciones 0|fails 0/.test(r.out);
function mk(d) { fs.mkdirSync(d, { recursive: true }); for (const n of ['src', 'ai', 'tests']) cp.execSync(`cp -r ${ROOT}/${n} ${d}/`); for (const n of ['cards', 'mod', 'tools', 'web']) { try { fs.symlinkSync(path.join(ROOT, n), path.join(d, n)); } catch (e) { } } }
function run(d, t, a) { const r = cp.spawnSync('node', [path.join(d, 'tests', t), ...(a ? a.split(' ') : [])], { cwd: d, encoding: 'utf8', timeout: 150000 }); return { status: r.status === null ? 124 : r.status, out: (r.stdout || '') + (r.stderr || '') }; }
const base = '/tmp/o31/base'; cp.execSync('rm -rf /tmp/o31'); mk(base);
for (const [t, a] of SUITE.concat(SLOW)) { const r = run(base, t, a); if (r.status !== 0) { console.log('LA BATERÍA YA FALLA SIN MUTAR:', t, r.out.slice(-200)); process.exit(2); } }
const rep = []; let w = 0, nw = 0, nm = 0, ns = 0;
for (const a of atoms) {
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(a.id)) continue;
  if (!a.mut) { nm++; rep.push({ id: a.id, estado: 'sin-mutante', nota: a.why }); console.log('SIN MUTANTE ', a.id, a.why || ''); continue; }
  const d = '/tmp/o31/m'; cp.execSync('rm -rf ' + d); mk(d); const f = path.join(d, 'src', a.file || 'engine.js'); const src = fs.readFileSync(f, 'utf8');
  if (!src.includes(a.mut[0])) { ns++; rep.push({ id: a.id, estado: 'sin-sitio' }); console.log('SIN SITIO   ', a.id); continue; }
  fs.writeFileSync(f, src.replace(a.mut[0], a.mut[1]));
  if (cp.spawnSync('node', ['--check', f]).status !== 0) { ns++; rep.push({ id: a.id, estado: 'sintaxis' }); console.log('SINTAXIS    ', a.id); continue; }
  let by = null; for (const [t, ar] of SUITE.concat(SLOW)) { const r = run(d, t, ar); if (failed(r)) { by = t; break; } }
  if (by) { w++; rep.push({ id: a.id, estado: 'vigilada', por: by }); console.log('VIGILADA    ', a.id, '←', by); } else { nw++; rep.push({ id: a.id, estado: 'SIN-VIGILAR' }); console.log('SIN VIGILAR ', a.id); }
}
fs.writeFileSync('/tmp/oracle31_report.json', JSON.stringify({ frases: all.length, clases: cls, rep }, null, 1));
console.log(`ÁTOMOS ${atoms.length}: vigilados ${w} · SIN VIGILAR ${nw} · sin mutante ${nm} · sin sitio/sintaxis ${ns}`);
process.exit(nw || ns ? 1 : 0);
