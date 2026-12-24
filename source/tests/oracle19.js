'use strict';
/* ORÁCULO 19 — DIFERENCIAL DE REGRESIÓN + MAESTRO DORADO (independiente de los oráculos 1-18).
   Pregunta distinta: «¿han cambiado las correcciones de hoy el comportamiento del juego donde NO debían?». Se ejecutan DOS motores completos y separados (procesos distintos):
   LÍNEA BASE = tests/baseline/src (motor y cartas ANTES de la pureza de estado de cartas y de las guardas de entradas inválidas, ya con Brook/Sheep Walker/Hayward) y ACTUAL = src.
   (D) Para ≥300 partidas (1-6 jugadores, con y sin cartas; decisiones aleatorias con semilla propia y también de la IA a los 3 niveles) cada decisión debe ofrecer las MISMAS opciones y dejar el MISMO estado
       (JSON normalizado: sin `cs` vacíos, que es lo único que la corrección de pureza elimina a propósito); el estado final y la puntuación son idénticos. Cualquier otra diferencia se imprime con su ruta.
   (G) Maestro dorado: huella del estado final de cada partida de la serie fija guardada en tests/golden19.json; si cambia, se exige revisión humana (GOLDEN=1 regenera tras revisar). Cubre regresiones futuras.
   (N) Normalización documentada y comprobada: la línea base deja más `cs` vacíos que el actual (los de lectura de IA/puntuación); los que crean los eventos del propio motor son deterministas y quedan en ambos.
   Uso: node tests/oracle19.js [partidas] [semilla]   MUT=<id>   GOLDEN=1 para regenerar */
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
if (process.argv[2] === '--trace') {   // ---- proceso hijo: genera la traza con el motor del directorio dado ----
  const dir = path.resolve(process.argv[3]), N = +process.argv[4], seed0 = +process.argv[5];
  const E = require(dir + '/engine.js'), C = require(dir + '/cards.js'); require(dir + '/cards_minor_fx.js'); require(dir + '/cards_occ_fx.js'); const AI = require(dir + '/ai.js'); const W = require(path.resolve(__dirname, '../ai/weights_state.json'));
  const WT = { easy: Float64Array.from(W.snap.easy), medium: Float64Array.from(W.snap.medium), hard: Float64Array.from(W.w) }, LV = ['easy', 'medium', 'hard'];
  const norm = s => { const h = s.cardHooks; s.cardHooks = undefined; const o = JSON.parse(JSON.stringify(s)); s.cardHooks = h; (o.players || []).forEach(p => { if (p.cs) { for (const k of Object.keys(p.cs)) if (p.cs[k] && Object.keys(p.cs[k]).length === 0) delete p.cs[k]; if (Object.keys(p.cs).length === 0) delete p.cs; } }); return o; };
  const hash = str => { let a = 2166136261 >>> 0; for (let i = 0; i < str.length; i++) { a ^= str.charCodeAt(i); a = Math.imul(a, 16777619) >>> 0; } return a.toString(36); };
  let emptyCs = 0; const out = [];
  for (let g = 0; g < N; g++) {
    const np = 1 + (g % 6), cards = (g >> 1) % 2 === 0 || np === 1 && g % 4 === 0, seed = seed0 + g, mode = g % 4;   // mode 0-1 aleatorio, 2 IA mezclada, 3 IA difícil
    const players = Array.from({ length: np }, (_, i) => ({ name: 'P' + i, human: mode < 2 || i === 0 }));
    const s = (cards ? C : E).newGame({ players, seed, settings: { notices: true, cards } }); E.run(s);
    let x = (seed * 2654435761) >>> 0; const r = () => { x = (x + 0x6D2B79F5) | 0; let z = Math.imul(x ^ x >>> 15, 1 | x); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
    const rng = AI.mulberry(seed * 5 + 1); const steps = []; let n = 0;
    while (s.pending && !s.over && n++ < 60000) {
      const pd = s.pending, pl = s.players[pd.pid]; let i;
      if (pd.kind === 'notice' && !pl.human) i = 0; else if (pl.human) i = Math.floor(r() * pd.options.length); else { const lv = mode === 3 ? 'hard' : LV[(g + pd.pid) % 3]; i = AI.decide(s, WT[lv], lv, rng).i; }
      const sig = pd.kind + '|' + pd.pid + '|' + pd.options.map(o => o.id).join(',');
      s.cardHooks && 0; E.choose(s, i); const ns = norm(s); for (const p of s.players) if (p.cs) for (const k of Object.keys(p.cs)) if (Object.keys(p.cs[k]).length === 0) emptyCs++;
      steps.push(hash(sig) + ':' + i + ':' + hash(JSON.stringify(ns)));
    }
    const sc = E.score(s); out.push({ g, np, cards, seed, mode, n: steps.length, over: s.over, steps, fin: hash(JSON.stringify(norm(s))), score: hash(JSON.stringify(sc)) });
  }
  fs.writeFileSync(process.argv[6], JSON.stringify({ emptyCs, games: out })); process.exit(0);
}
const MUT = process.env.MUT || '';
const N = +process.argv[2] || 300; const seed0 = +process.argv[3] || 19100;
const J = JSON.stringify; let checks = 0, viol = 0; const seen = {};
function chk(rule, ok, info) { checks++; if (!ok) { viol++; seen[rule] = (seen[rule] || 0) + 1; if (seen[rule] <= 3) console.log('VIOLACIÓN', rule, info === undefined ? '' : J(info).slice(0, 300)); } }
function trace(dir) { const f = path.join(os.tmpdir(), 'o19-' + process.pid + '-' + Math.random().toString(36).slice(2) + '.json'); cp.execFileSync('node', [__filename, '--trace', dir, String(N), String(seed0), f], { timeout: 540000 }); const r = JSON.parse(fs.readFileSync(f, 'utf8')); fs.unlinkSync(f); return r; }
let curDir = path.resolve(__dirname, '../src'); const tmpDirs = [];
if (MUT) {   // mutación: copia del motor actual con un cambio de comportamiento
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'o19-')); tmpDirs.push(d); for (const f of fs.readdirSync(curDir)) if (!f.startsWith('_')) fs.copyFileSync(path.join(curDir, f), path.join(d, f));
  const rep = (file, a, b) => { const p = path.join(d, file); let s = fs.readFileSync(p, 'utf8'); if (!s.includes(a)) throw new Error('mut: ' + a); fs.writeFileSync(p, s.replace(a, b)); };
  if (MUT === 'peekeffect') rep('cards.js', 'if (!hadCs && Object.keys(p.cs).length === 0) delete p.cs;', 'if (!hadCs && Object.keys(p.cs).length === 0) delete p.cs; if (p.food > 0 && p.cs && Math.random() < 0) p.food--;');
  if (MUT === 'guardshift') rep('engine.js', "if (!Number.isInteger(i) || i < 0 || i >= pend.options.length) return s;", "if (!Number.isInteger(i) || i < 0 || i >= pend.options.length) return s; if (i === 1 && pend.kind === 'feed') i = 0;");
  if (MUT === 'startfood') rep('engine.js', "Math.floor(opts.bonusFood[i]) : 0); });", "Math.floor(opts.bonusFood[i]) : 0) + (i === 1 && np === 3 ? 1 : 0); });");
  if (MUT === 'nopeek') rep('cards.js', 'if (!had && Object.keys(o).length === 0) {', 'if (false) {');
  curDir = d;
}
process.on('exit', () => tmpDirs.forEach(d => { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) { } }));
const t0 = Date.now();
const base = trace(path.resolve(__dirname, 'baseline/src')), cur = trace(curDir);
chk('N-peek-effect', cur.emptyCs < base.emptyCs, { base: base.emptyCs, cur: cur.emptyCs });   // el actual deja menos estados vacíos (los de lectura ya no); los creados por eventos del motor son deterministas y siguen
chk('D-count', base.games.length === N && cur.games.length === N, { b: base.games.length, c: cur.games.length });
let diffGames = 0, steps = 0;
for (let g = 0; g < Math.min(base.games.length, cur.games.length); g++) {
  const a = base.games[g], b = cur.games[g]; steps += a.n;
  chk('D-finish', a.over && b.over, { g, a: a.over, b: b.over });
  let k = 0; const L = Math.min(a.steps.length, b.steps.length); while (k < L && a.steps[k] === b.steps[k]) k++;
  const same = k === L && a.steps.length === b.steps.length && a.fin === b.fin && a.score === b.score;
  chk('D-identical', same, { g, np: a.np, cards: a.cards, mode: a.mode, firstDiffStep: k, of: [a.steps.length, b.steps.length], sigSame: a.steps[k] && b.steps[k] ? a.steps[k].split(':')[0] === b.steps[k].split(':')[0] : null });
  if (!same) diffGames++;
}
// (G) maestro dorado
const gfile = path.resolve(__dirname, 'golden19.json'); const golden = cur.games.map(x => x.fin + '/' + x.score).join(',');
if (process.env.GOLDEN) { fs.writeFileSync(gfile, J({ N, seed0, golden })); console.log('golden19.json regenerado'); }
else if (fs.existsSync(gfile)) { const g = JSON.parse(fs.readFileSync(gfile, 'utf8')); if (g.N === N && g.seed0 === seed0) chk('G-golden', g.golden === golden, { msg: 'el comportamiento del motor cambió respecto al maestro dorado: revisar y regenerar con GOLDEN=1' }); else console.log('(G) omitido: N/seed distintos del dorado (' + g.N + '/' + g.seed0 + ')'); }
else console.log('(G) no existe golden19.json (ejecutar con GOLDEN=1)');
console.log('Partidas', N, '· pasos comparados', steps, '· partidas con diferencia', diffGames, '· cs vacíos línea base', base.emptyCs, 'actual', cur.emptyCs);
console.log(viol ? 'VIOLACIONES: ' + viol : 'SIN VIOLACIONES', '· comprobaciones:', checks, '· ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
process.exit(viol ? 1 : 0);
