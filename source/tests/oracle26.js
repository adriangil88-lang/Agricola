'use strict';
/* ORÁCULO 26 — PRUEBA DE MUTACIÓN AUTOMÁTICA (el oráculo de los oráculos).
   Mide la capacidad de detección de TODA la batería de auditoría. Genera mutantes deterministas del motor (src/engine.js y src/cards.js): cambio de operador (>=,<=,>,<, &&/||, +/-) y de constante numérica (n→n+1)
   fuera de cadenas/comentarios/líneas de texto; cada mutante se ejecuta en una copia aislada contra la batería rápida (oráculos 3,4,5,9,10,11,12,13, audit12, rules_audit, units, 2, 1 y 6; un mutante es MUERTO si alguna sale con error,
   violaciones o se cuelga). Si SOBREVIVE, se compara su huella de comportamiento (70 partidas aleatorias 1-6 jugadores, con/sin cartas) con la del original:
     - misma huella  → «equivalente probable en 70 partidas» (código muerto / rama no alcanzada por partidas aleatorias; se lista para revisión).
     - huella distinta → HUECO REAL de la auditoría: el mutante cambia el juego y ningún oráculo lo detecta (se imprime el diff).
   Uso: node tests/oracle26.js [nº mutantes=30] [semilla=26000]   (ONLY=<k> para repetir un mutante)  — tarda ~20-60 min; ejecutar en segundo plano. Informe: /tmp/oracle26_report.json */
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '..'); const NM = +process.argv[2] || 30; let x0 = (+process.argv[3] || (process.env.MODE === 'del' ? 27000 : 26000)) >>> 0;
const rnd = () => { x0 |= 0; x0 = x0 + 0x6D2B79F5 | 0; let z = Math.imul(x0 ^ x0 >>> 15, 1 | x0); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
const FILES = process.env.FILES ? process.env.FILES.split(',') : ['engine.js', 'cards.js'];
const SUITE = [['oracle_units', 30], ['oracle29', 60], ['oracle28', 60], ['oracle3', 30], ['oracle4', 30], ['oracle5', 30], ['rules_audit', 30], ['audit12', 30], ['oracle13', 30], ['oracle11', 30], ['oracle9', 40], ['oracle12', 40], ['oracle10', 40], ['oracle2', 80], ['oracle', 120], ['oracle6', 150]];
const EXT = process.env.EXT ? process.env.EXT.split(',').map(x => { const [n, t] = x.split(':'); return [n, +t || 300]; }) : null;
const failed = (rc, out) => rc !== 0 || /VIOLACIONES: [1-9]|fails [1-9]|violaciones [1-9]|Error:|Cannot find|"fallos":[1-9]|bad [1-9]|no def: [1-9]|unitarias FALL/i.test(out);
function sitesDel(src) {  // MODE=del: sentencias de efecto de una sola línea (se borran)
  const out = []; let off = 0; const L = src.split('\n');
  L.forEach((line, i) => {
    const t = line.trim(); const ok = /^(?!(const|let|var|return|if|for|while|else|function|throw|case|break|continue)\b)[\w$.\[\]'"() ,+*/-]*?(\+=|-=|\*=|=(?!=)|\+\+|--)[^;{}]*;$/.test(t) || /^(?!(return|log|if|for|while|throw)\b)[\w$.]+\([^;{}]*\);$/.test(t);
    const prevCtl = i > 0 && /^(if|else|for|while)\b.*[^{;]$/.test(L[i - 1].trim());
    if (ok && !prevCtl && !/log\(|notice|label/.test(t) && !t.startsWith('//')) { const st = off + line.indexOf(t); out.push([st, t.length, ';', 'borrar «' + t.slice(0, 50) + '»']); }
    off += line.length + 1;
  });
  return out;
}
const LITG = [['forest', 'clayPit', 'reedBank', 'fishing', 'grainSeeds', 'farmland', 'dayLaborer', 'meetingPlace', 'lessons1', 'westQuarry', 'eastQuarry', 'sheepMarket', 'pigMarket', 'cattleMarket', 'houseRedev', 'farmRedev', 'fencing', 'vegSeeds', 'cultivation', 'grainUtil', 'basicWish', 'urgentWish', 'majorImp', 'farmExpansion'], ['wood', 'clay', 'reed', 'stone', 'grain', 'veg', 'food'], ['sheep', 'boar', 'cattle'], ['wood', 'clay', 'stone'], ['sow', 'bake', 'plow', 'fence', 'build', 'renovate', 'use', 'harvest', 'feed', 'intake'], ['fields', 'fence', 'stable', 'cells', 'majors', 'minors', 'occs']];
function sitesLit(src) {  // MODE=lit: literales de texto de reglas (ids de casilla, recursos, animales, tipos de fase) -> otro del mismo grupo
  const out = []; let off = 0; const L = src.split('\n');
  L.forEach((line, i) => { const t = line.trim(); if (!t.startsWith('//') && !/log\(|notice|label|text:|name:/.test(line)) { const re = /'([A-Za-z0-9]+)'/g; let m; while ((m = re.exec(line))) { const g = LITG.find(G => G.includes(m[1])); if (g) { const alts = g.filter(x => x !== m[1]); out.push([off + m.index, m[0].length, "'" + alts[(m.index + i) % alts.length] + "'", 'literal ' + m[1] + '→' + alts[(m.index + i) % alts.length]]); } } } off += line.length + 1; });
  return out;
}
function sites(src) {  // posiciones mutables fuera de cadenas y comentarios
  const out = []; let off = 0;
  for (const line of src.split('\n')) {
    const t = line.trim(); const skip = t.startsWith('//') || /label|name:|desc|text:|title|log\.push|notice|msg|\bt: '/.test(line);
    if (!skip) {
      let q = null; for (let i = 0; i < line.length; i++) {
        const c = line[i]; if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
        if (c === "'" || c === '"' || c === '`') { q = c; continue; } if (c === '/' && line[i + 1] === '/') break;
        const two = line.substr(i, 2), three = line.substr(i, 3);
        if (three === '>= ' ) out.push([off + i, 2, '> ', 'ge→gt']); else if (three === '<= ') out.push([off + i, 2, '< ', 'le→lt']);
        else if (two === '&&') out.push([off + i, 2, '||', 'and→or']); else if (two === '||') out.push([off + i, 2, '&&', 'or→and']);
        else if (c === '>' && line[i + 1] === ' ' && line[i - 1] === ' ') out.push([off + i, 1, '>=', 'gt→ge']); else if (c === '<' && line[i + 1] === ' ' && line[i - 1] === ' ') out.push([off + i, 1, '<=', 'lt→le']);
        else if (c === '+' && line[i - 1] === ' ' && line[i + 1] === ' ') out.push([off + i, 1, '-', 'plus→minus']); else if (c === '-' && line[i - 1] === ' ' && line[i + 1] === ' ') out.push([off + i, 1, '+', 'minus→plus']);
        else if (/[1-9]/.test(c) && !/[\w.$]/.test(line[i - 1] || ' ') && !/[\w.]/.test(line[i + 1] || ' ')) out.push([off + i, 1, String(+c + 1), 'const ' + c + '→' + (+c + 1)]);
      }
    }
    off += line.length + 1;
  }
  return out;
}
function run(dir, script, to) { const r = cp.spawnSync('node', ['tests/' + script + '.js'], { cwd: dir, encoding: 'utf8', timeout: to * 1000, maxBuffer: 1 << 26 }); return { rc: r.status === null ? 124 : r.status, out: (r.stdout || '') + (r.stderr || '') }; }
function lineOf(src, pos) { return src.slice(0, pos).split('\n').length; }
// baseline
const base = path.join('/tmp/m26', 'base'); fs.rmSync('/tmp/m26', { recursive: true, force: true }); fs.mkdirSync(base, { recursive: true });
function mkdir(d) { fs.mkdirSync(d, { recursive: true }); for (const n of ['src', 'ai', 'tests']) cp.execSync(`cp -r ${ROOT}/${n} ${d}/`); for (const n of ['cards', 'mod', 'tools', 'web']) { try { fs.symlinkSync(path.join(ROOT, n), path.join(d, n)); } catch (e) { } } }
mkdir(base); const baseHash = run(base, 'oracle26_trace', 120).out.trim(); console.log('huella base', baseHash);
for (const [s, to] of (EXT ? [] : SUITE.slice(0, 8))) { const r = run(base, s, to); if (failed(r.rc, r.out)) { console.log('LA BATERÍA YA FALLA SIN MUTAR:', s, r.out.slice(-200)); process.exit(2); } }
const pool = []; for (const f of FILES) { const src = fs.readFileSync(path.join(ROOT, 'src', f), 'utf8'); for (const s of (process.env.MODE === 'del' ? sitesDel(src) : process.env.MODE === 'lit' ? sitesLit(src) : sites(src))) pool.push({ f, s, src }); }
console.log(`${pool.length} sitios mutables; muestreo de ${NM}`);
const picked = []; const used = new Set(); while (picked.length < NM && used.size < pool.length) { const k = Math.floor(rnd() * pool.length); if (used.has(k)) continue; used.add(k); picked.push(pool[k]); }
const rep = []; let killed = 0, noeq = 0, eq = 0, bad = 0; const only = process.env.ONLY ? +process.env.ONLY : -1;
picked.forEach((m, k) => {
  if (only >= 0 && k !== only) return;
  const [pos, len, rep_, tag] = m.s; const msrc = m.src.slice(0, pos) + rep_ + m.src.slice(pos + len); const ln = lineOf(m.src, pos), ctxl = m.src.split('\n')[ln - 1].trim().slice(0, 110);
  const d = `/tmp/m26/${k}`; mkdir(d); fs.writeFileSync(path.join(d, 'src', m.f), msrc);
  const chkSyn = cp.spawnSync('node', ['--check', path.join(d, 'src', m.f)]); if (chkSyn.status !== 0) { bad++; rep.push({ k, f: m.f, ln, tag, estado: 'sintaxis-invalida' }); cp.execSync('rm -rf ' + d); return; }
  let by = null; for (const [s, to] of (EXT || SUITE)) { const r = run(d, s, to); if (failed(r.rc, r.out)) { by = s; break; } }
  if (by) { killed++; rep.push({ k, f: m.f, ln, tag, estado: 'MUERTO', por: by }); console.log(`#${k} ${m.f}:${ln} ${tag} → muerto por ${by}`); }
  else { const h = run(d, 'oracle26_trace', 120).out.trim(); if (h === baseHash) { eq++; rep.push({ k, f: m.f, ln, tag, estado: 'equivalente-probable', linea: ctxl }); console.log(`#${k} ${m.f}:${ln} ${tag} → sobrevive, misma huella (equivalente probable) :: ${ctxl}`); } else { noeq++; rep.push({ k, f: m.f, ln, tag, estado: 'HUECO-REAL', linea: ctxl }); console.log(`#${k} ${m.f}:${ln} ${tag} → HUECO REAL: cambia el juego y ningún oráculo lo detecta :: ${ctxl}`); } }
  cp.execSync('rm -rf ' + d);
});
fs.writeFileSync((process.env.OUT || (process.env.MODE === 'del' ? '/tmp/oracle27_report.json' : process.env.MODE === 'lit' ? '/tmp/oracle29_report.json' : '/tmp/oracle26_report.json')), JSON.stringify(rep, null, 1));
const eff = killed + noeq; console.log(`MUTANTES: ${rep.length} · muertos ${killed} · equivalentes probables ${eq} · huecos reales ${noeq} · sintaxis ${bad} · puntuación de mutación (muertos/(muertos+huecos)) ${(100 * killed / Math.max(1, eff)).toFixed(0)} %`);
process.exit(noeq ? 1 : 0);
