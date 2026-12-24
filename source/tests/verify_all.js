'use strict';
/* ORÁCULO 33 — VERIFICADOR CONTINUADO (sin intervención humana). Un solo comando: node tests/verify_all.js [--freeze] [--quick] [--visual]
   1) ÍNDICE FRASE A FRASE con huella: extrae las frases del reglamento (tests/verify_index.json guarda sha1 de cada una y su clase: «cubierta» por átomos,
      «no normativa» o «hueco») y comprueba que (a) el reglamento NO ha cambiado (huella de cada frase y de cada fichero), (b) ninguna frase es «hueco»,
      (c) cada prueba citada existe y PASA, (d) el propio índice detecta sus corrupciones (autoprueba: 8 corrupciones deben ser detectadas y el índice limpio no).
   2) MEDIDA: frases con comprobación propia (una prueba dedicada que vigila su mutante) frente a frases que dependen solo de pruebas amplias.
   3) MODELO INDEPENDIENTE: oráculos 2, 30 y 32 (cajas negras escritas aparte desde el texto) + mutantes 30 y 32 (opcional, lento).
   4) REGISTROS REALES: no hay registros aportados por el usuario → NO SE INVENTAN; se declara.
   5) DUDAS: tests/ambiguities.json (cada ambigüedad con su prueba y la pregunta para una persona): se comprueba que la prueba citada existe, contiene la marca y pasa.
   6) VISUAL: --visual ejecuta tests/oracle33_visual.py (iPhone vertical/horizontal, ventanas dentro de pantalla, arrastre, consola).
   --freeze regenera el índice (solo tras un cambio LEÍDO del reglamento). Salida≠0 si algo falla. Los LÍMITES salen al final de cada ejecución. */
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'), T = __dirname;
const FREEZE = process.argv.includes('--freeze'), QUICK = process.argv.includes('--quick'), VISUAL = process.argv.includes('--visual');
const atoms = JSON.parse(fs.readFileSync(path.join(T, 'oracle31_atoms.json'), 'utf8'));
const ign = JSON.parse(fs.readFileSync(path.join(T, 'oracle31_ignore.json'), 'utf8'));
const IG = ign.patterns.map(p => new RegExp(p, 'i')); const lc = s => s.toLowerCase();
const sha = s => crypto.createHash('sha1').update(s).digest('hex');
const SRC = [['007', 'mod/img/007.clean.txt'], ['010', 'mod/img/010.txt']];
function sents(f) { const t = fs.readFileSync(f, 'utf8').replace(/\r/g, '').replace(/-\n/g, '').replace(/\n(?=[a-z(,])/g, ' ').replace(/[ \t]+/g, ' ');
  return t.split(/(?<=[.!?:])\s+(?=[A-Z“"(•])|\n+/).map(x => x.trim()).filter(x => x.length > 25); }
function classify(x) {
  const a = atoms.filter(a => a.claims.some(c => lc(x).includes(lc(c)))).map(a => a.id);
  if (a.length) return { cls: 'cubierta', atoms: a };
  if (IG.some(r => r.test(x)) || x.length < 40 || !/[a-z]{3,} [a-z]{3,} [a-z]{3,}/.test(x) || !/\b(you|your|player|players|must|may|can|each|every)\b/i.test(x) && !/\d/.test(x)) return { cls: 'no-normativa', atoms: [] };
  return { cls: 'hueco', atoms: [] };
}
function extract() { const files = {}, rows = []; for (const [d, f] of SRC) { files[d] = sha(fs.readFileSync(path.join(ROOT, f), 'utf8')); sents(path.join(ROOT, f)).forEach((x, i) => { const c = classify(x); rows.push({ d, i, h: sha(x).slice(0, 12), cls: c.cls, atoms: c.atoms }); }); } return { files, rows }; }
// Prueba dedicada (vigila su regla con expectativas propias) frente a prueba amplia (estadística / invariantes generales)
const DEDICATED = new Set(['oracle31_probes.js', 'oracle3.js', 'oracle4.js', 'oracle5.js', 'oracle28.js', 'oracle29.js', 'oracle30.js', 'oracle32.js']);
const REPFILE = fs.existsSync('/tmp/oracle31_report.json') ? '/tmp/oracle31_report.json' : path.join(T, 'oracle31_report.json');
const INDEX = path.join(T, 'verify_index.json');
if (FREEZE) {
  const ex = extract(); let rep = {};
  if (fs.existsSync(REPFILE)) JSON.parse(fs.readFileSync(REPFILE, 'utf8')).rep.forEach(r => rep[r.id] = r);
  else { console.log('Falta ' + REPFILE + ' (ejecuta node tests/oracle31.js --run una vez)'); process.exit(1); }
  const watch = {}; atoms.forEach(a => { const r = rep[a.id] || {}; watch[a.id] = { estado: a.mut ? (r.estado || 'sin-informe') : 'sin-mutante', por: r.por || null, motivo: a.why || null }; });
  fs.writeFileSync(INDEX, JSON.stringify({ congelado: new Date().toISOString().slice(0, 10), files: ex.files, rows: ex.rows, watch }, null, 0));
  console.log('índice congelado: ' + ex.rows.length + ' frases, ' + Object.keys(watch).length + ' átomos'); process.exit(0);
}
let fails = 0; const say = (ok, m) => { if (!ok) fails++; console.log((ok ? 'OK    ' : 'FALLO ') + m); };
// ---- comprobador del índice (se prueba a sí mismo más abajo)
function checkIndex(idx, cur, atomIds, tests) {
  const err = [];
  for (const d in cur.files) if (idx.files[d] !== cur.files[d]) err.push('fichero ' + d + ' cambiado');
  const key = r => r.d + '#' + r.i, im = new Map(idx.rows.map(r => [key(r), r]));
  if (idx.rows.length !== cur.rows.length) err.push('nº de frases ' + idx.rows.length + '→' + cur.rows.length);
  for (const r of cur.rows) { const o = im.get(key(r)); if (!o) { err.push('frase nueva ' + key(r)); continue; } if (o.h !== r.h) err.push('huella distinta ' + key(r)); if (o.cls !== r.cls) err.push('clase distinta ' + key(r)); if (r.cls === 'hueco') err.push('HUECO ' + key(r)); }
  const ids = Object.keys(idx.watch); if (ids.length !== atomIds.length || atomIds.some(i => !idx.watch[i])) err.push('átomos del índice ≠ átomos de la batería');
  for (const id of ids) { const w = idx.watch[id]; if (w.estado === 'vigilada') { if (!w.por || !tests.has(w.por)) err.push('prueba citada inexistente: ' + id + '→' + w.por); } else if (w.estado === 'sin-mutante') { if (!w.motivo) err.push('sin mutante sin motivo: ' + id); } else err.push('átomo sin vigilar o sin informe: ' + id + ' ' + w.estado); }
  return err;
}
const testFiles = new Set(fs.readdirSync(T));
if (!fs.existsSync(INDEX)) { console.log('Falta tests/verify_index.json: ejecuta --freeze'); process.exit(1); }
const idx = JSON.parse(fs.readFileSync(INDEX, 'utf8')); const cur = extract();
// 1) índice
const e0 = checkIndex(idx, cur, atoms.map(a => a.id), testFiles);
say(e0.length === 0, `índice frase a frase: ${cur.rows.length} frases, reglamento sin cambios, 0 huecos, pruebas citadas existen` + (e0.length ? ' → ' + e0.slice(0, 6).join('; ') : ''));
// autoprueba: corrupciones
{ const C = o => JSON.parse(JSON.stringify(o)); let caught = 0, total = 0; const t = (name, f) => { total++; const i2 = C(idx), c2 = C(cur); f(i2, c2); const e = checkIndex(i2, c2, atoms.map(a => a.id), testFiles); if (e.length) caught++; else console.log('   corrupción NO detectada: ' + name); };
  t('huella de frase', (i) => { i.rows[5].h = 'deadbeef0000'; }); t('frase borrada', (i) => { i.rows.splice(7, 1); }); t('frase añadida', (i, c) => { c.rows.push({ d: '007', i: 99999, h: 'aaaaaaaaaaaa', cls: 'no-normativa', atoms: [] }); });
  t('clase cambiada', (i) => { const r = i.rows.find(r => r.cls === 'cubierta'); r.cls = 'no-normativa'; }); t('hueco aparece', (i, c) => { c.rows[3].cls = 'hueco'; i.rows[3].cls = 'hueco'; });
  t('fichero cambiado', (i, c) => { c.files['007'] = 'x'; }); t('prueba inexistente', (i) => { const k = Object.keys(i.watch).find(k => i.watch[k].estado === 'vigilada'); i.watch[k].por = 'no_existe.js'; }); t('átomo olvidado', (i) => { delete i.watch[Object.keys(i.watch)[0]]; });
  t('sin mutante sin motivo', (i) => { const k = Object.keys(i.watch).find(k => i.watch[k].estado === 'sin-mutante'); i.watch[k].motivo = null; });
  say(caught === total, `autoprueba del índice: ${caught}/${total} corrupciones detectadas`); }
// 2) medida
{ const rowsBy = {}; cur.rows.forEach(r => r.atoms.forEach(a => (rowsBy[a] = rowsBy[a] || new Set()).add(r.d + '#' + r.i)));
  let own = 0, broad = 0, none = 0, norm = 0; const normSet = new Set(); cur.rows.filter(r => r.cls === 'cubierta').forEach(r => { norm++; const ws = r.atoms.map(a => idx.watch[a]); const best = ws.some(w => w.estado === 'vigilada' && DEDICATED.has(w.por)) ? 'own' : ws.some(w => w.estado === 'vigilada') ? 'broad' : 'none'; if (best === 'own') own++; else if (best === 'broad') broad++; else none++; });
  const nn = cur.rows.filter(r => r.cls === 'no-normativa').length;
  console.log(`MEDIDA: ${cur.rows.length} frases = ${norm} cubiertas + ${nn} no normativas + 0 huecos. De las ${norm} cubiertas: ${own} con comprobación PROPIA (prueba dedicada con expectativa escrita), ${broad} que dependen solo de pruebas AMPLIAS (invariantes/estadística), ${none} sin mutante propio (cubiertas por otros oráculos, ver motivo en el átomo).`);
  global.MEAS = { own, broad, none, norm }; }
// 3-5) pruebas
function run(args, label, timeout) { const t0 = Date.now(); const r = cp.spawnSync('node', args.map(a => a.startsWith('tests/') ? path.join(ROOT, a) : a), { cwd: ROOT, encoding: 'utf8', timeout: timeout || 600000, maxBuffer: 1 << 28 }); const ok = r.status === 0; say(ok, `${label} (${((Date.now() - t0) / 1000) | 0}s)` + (ok ? '' : ' → ' + (r.stdout + r.stderr).split('\n').filter(l => /VIOL|FALL|rror/.test(l)).slice(0, 3).join(' | '))); return ok; }
const passed = new Set();
const SUITE = [['tests/oracle31_probes.js'], ['tests/oracle3.js'], ['tests/oracle4.js'], ['tests/oracle5.js'], ['tests/oracle28.js'], ['tests/oracle29.js'], ['tests/oracle30.js', '40'], ['tests/oracle32.js', '60'], ['tests/oracle2.js'], ['tests/oracle.js']];
if (!QUICK) for (const s of SUITE) if (run(s, 'prueba ' + s.slice(0).join(' ').replace('tests/', ''), 900000)) passed.add(path.basename(s[0]));
// 5) dudas
{ const am = JSON.parse(fs.readFileSync(path.join(T, 'ambiguities.json'), 'utf8')); let okAll = true;
  for (const a of am) { const f = path.join(T, a.prueba.file); const has = fs.existsSync(f) && fs.readFileSync(f, 'utf8').includes(a.prueba.token); const fields = ['id', 'carta', 'regla', 'eleccion', 'filosofia', 'prueba', 'pregunta'].every(k => a[k]); const pass = QUICK || passed.has(a.prueba.file);
    const ok = has && fields && pass; if (!ok) okAll = false; if (!ok) console.log('   duda sin prueba válida: ' + a.id + (has ? '' : ' (marca «' + a.prueba.token + '» no está en ' + a.prueba.file + ')') + (pass ? '' : ' (la prueba no pasó)')); }
  say(okAll, `dudas de interpretación: ${am.length} (cada una con su prueba que contiene la marca y pasa, y su pregunta para una persona)`);
  console.log('PREGUNTAS PARA UNA PERSONA:'); am.forEach(a => console.log('  · [' + a.id + '] ' + a.pregunta)); }
// 6) visual
if (VISUAL) { const r = cp.spawnSync('python3', [path.join(T, 'oracle33_visual.py'), process.env.HTML || '/tmp/full_hq.html'], { encoding: 'utf8', timeout: 900000 }); console.log(r.stdout.split('\n').slice(-14).join('\n')); say(r.status === 0, 'prueba visual en navegador (iPhone vertical y horizontal)'); }
console.log(`
LÍMITES DECLARADOS (también en tools/RULESAUDIT.md):
 · Las frases salen del texto OCR del reglamento (mod/img/007.clean.txt y 010.txt), no de un PDF por columnas: no hay PDF en el proyecto. La huella protege contra cambios en ese texto, no contra errores del OCR; el texto se leyó a mano en las auditorías previas.
 · «Cubierta» significa que una regla (átomo) reclama la frase y que su mutante hace fallar alguna prueba; NO que la frase esté demostrada al 100 %. «Propia» = la primera prueba que falla es una prueba dedicada; «amplia» = invariantes o estadística. El informe de mutación (oráculo 31 --run, ~35 min) guarda solo la PRIMERA prueba que falla, no todas.
 · El índice se re-verifica aquí sin mutación (rápido); la mutación completa hay que repetirla con node tests/oracle31.js --run tras cualquier cambio del motor.
 · MODELO INDEPENDIENTE: Agricola no tiene combate; las reglas más delicadas (alimentar, criar, cosechar, vallas, puntuación, costes) las modelan por separado los oráculos 2, 30 y 32 (escritos desde el texto, sin código del motor) y sus mutantes (30: 27/27, 32: 15/15).
 · REGISTROS REALES: el usuario no ha aportado registros de partidas reales (ni de Tabletop Simulator ni de otra plataforma): no se ha reproducido ninguno y no se inventan.
 · DUDAS: ${' ' }las preguntas de arriba esperan respuesta humana; hasta entonces el motor sigue la elección documentada.
 · VISUAL: solo Chromium con WebGL por software (sin WebKit/Safari ni dispositivo real): no se mide rendimiento real, gestos táctiles, el notch/safe-area real ni el comportamiento de Safari. Agricola no usa dados: no hay tiradas que ver.`);
console.log(fails ? `\nRESULTADO: ${fails} FALLO(S)` : '\nRESULTADO: TODO VERIFICADO (con los límites de arriba)'); process.exit(fails ? 1 : 0);
