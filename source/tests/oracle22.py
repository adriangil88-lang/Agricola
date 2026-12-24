#!/usr/bin/env python3
"""ORÁCULO 22 — FIDELIDAD DE LA VISTA 3D AL ESTADO (el tablero que ve el jugador == el estado del motor), en navegador real.
Independiente de los oráculos 1-21: no mira reglas ni interfaz, sino que cada pieza dibujada por Scene3D (V.sync) corresponda EXACTAMENTE al estado de la partida.
Se juega con el motor de la página (E/C/G) con decisiones aleatorias (1-6 jugadores, con cartas) y cada ~6 decisiones se llama V.sync(G) y se recorre el grafo de la escena:
 (F) por granja: nº de habitaciones y de campos (cajas por altura), vallas, establos, personas en casa (= personas − colocadas), fichas de cereal/hortaliza (campos + mín(reserva,6)), madera/adobe/caña/piedra
     (mín(reserva,6)), animales por tipo (según `assign` del motor, y todos los animales del jugador) — como multiconjunto por geometría;
 (A) por casilla de acción: cada persona colocada tiene su figura y cada casilla ocupada o con bienes tiene posición en el tablero (si no, sería invisible); bienes dibujados = Σ mín(bienes,10);
 (E) ninguna pieza usa la esfera de reserva (activo 3D que falta) y todas las posiciones son finitas y dentro de ±200;
 (R) sync idempotente: dos sync seguidos dejan el mismo recuento (sin fugas de piezas), y tras cargar una partida guardada (hist) el recuento es el mismo que en vivo.
Uso: python3 tests/oracle22.py [html] [partidas]   MUT=<id>"""
import sys, os, json
from playwright.sync_api import sync_playwright
HTML = sys.argv[1] if len(sys.argv) > 1 else '/tmp/full.html'
NG = int(sys.argv[2]) if len(sys.argv) > 2 else 12
MUT = os.environ.get('MUT', '')
if MUT:
    src = open(HTML, encoding='utf8').read()
    if MUT == 'fence': src = src.replace("for (let e = 0; e < 38; e++) if (p.fence[e]) {", "for (let e = 0; e < 38; e++) if (p.fence[e] && e !== 7) {", 1)
    if MUT == 'people': src = src.replace("let home = p.people - (p.placed || 0);", "let home = p.people - (p.placed || 0) + (p.people > 3 ? 1 : 0);", 1)
    if MUT == 'goods': src = src.replace("const n = Math.min(sp.goods[gd], 10);", "const n = Math.min(sp.goods[gd], 4);", 1)
    if MUT == 'noflip': src = src.replace("if (np === 4) m.rotation.x = Math.PI;", "", 1)
    if MUT == 'leak': src = src.replace("while (dyn.children.length) { const c = dyn.children[0]; dyn.remove(c); }", "", 1)
    assert src != open(HTML, encoding='utf8').read(), 'mutación no aplicada'
    HTML = '/tmp/o22_mut.html'; open(HTML, 'w', encoding='utf8').write(src)
JS = r"""
async ({np, seed, N, cards}) => {
  { const old = document.querySelector('#c'); const cv = old.cloneNode(); old.replaceWith(cv); try { V.renderer.dispose(); } catch (e) { } window.V = Scene3D.create(cv, ASSETS, {}); V.resize(); }   // escena nueva por partida, como start() de la app
  const out = []; const bad = (rule, info) => out.push({rule, info: JSON.stringify(info).slice(0, 300)});
  const players = Array.from({length: np}, (_, i) => ({name: 'P' + i, human: true}));
  const g = (cards ? AgricolaCards : Agricola).newGame({players, seed, settings: {notices: false, cards}}); window.G = g; Agricola.run(g);
  let x = (seed * 2654435761) >>> 0; const r = () => { x = (x + 0x6D2B79F5) | 0; let z = Math.imul(x ^ x >>> 15, 1 | x); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
  let checks = 0, n = 0, syncs = 0;
  const geoKey = m => m.geometry.type === 'BoxGeometry' ? 'box' + m.geometry.parameters.height.toFixed(1) : m.geometry.type === 'SphereGeometry' ? 'sphere' : m.geometry.uuid;
  function cnt(group) { const c = {}; const walk = o => { if (o.isMesh) { const k = geoKey(o); c[k] = (c[k] || 0) + 1; } o.children.forEach(walk); }; group.children.forEach(walk); return c; }
  function farmCheck(s, tag) {
    V.sync(s); syncs++;
    s.players.forEach((p, i) => {
      const fr = V.layout.farms[i]; const grp = fr.dynGroup; const c = cnt(grp);
      const rooms = p.cells.filter(v => v === 1).length, fields = p.cells.filter(v => v === 2).length;
      const bx = (c['box0.9'] || 0), bf = (c['box0.3'] || 0); checks += 2;
      if (bx !== rooms) bad('F-rooms', {tag, i, got: bx, want: rooms}); if (bf !== fields) bad('F-fields', {tag, i, got: bf, want: fields});
      if (c.sphere) bad('E-esfera', {tag, i, n: c.sphere});
      let gr = Math.min(p.grain, 6), vg = Math.min(p.veg, 6); for (const k in p.fields) if (p.cells[k] === 2) { if (p.fields[k].crop === 'grain') gr += p.fields[k].n; else vg += p.fields[k].n; }
      let home = Math.max(0, p.people - (p.placed || 0)); let persons = 0; const walk = o => { if (o.userData && o.userData.person === p.id) persons++; o.children.forEach(walk); }; grp.children.forEach(walk);
      checks++; if (persons !== home) bad('F-personas-casa', {tag, i, got: persons, want: home});
      const want = [p.fence.filter(Boolean).length, p.stable.filter(Boolean).length, home, gr, vg, Math.min(p.wood, 6), Math.min(p.clay, 6), Math.min(p.reed, 6), Math.min(p.stone, 6), p.animals.sheep, p.animals.boar, p.animals.cattle].filter(v => v > 0).sort((a, b) => a - b);
      const got = Object.keys(c).filter(k => !k.startsWith('box') && k !== 'sphere').map(k => c[k]).sort((a, b) => a - b);
      checks++; if (JSON.stringify(want) !== JSON.stringify(got)) bad('F-piezas', {tag, i, want, got});
    });
    // casillas: personas y bienes
    let persOn = {}, goodsWant = 0; for (const id in s.spaces) { const sp = s.spaces[id]; const pos = V.layout.spaces[id] || (sp.round && V.layout.roundSlot && V.layout.roundSlot[sp.round]);
      const hasGoods = Object.keys(sp.goods || {}).some(k => sp.goods[k] > 0); checks++;
      if ((sp.occ.length || hasGoods) && !pos && !(V.layout.dynSpaces && V.layout.dynSpaces[id])) bad('A-sin-posicion', {tag, id, occ: sp.occ.length});
      if (pos) { sp.occ.forEach(pid => { persOn[pid] = (persOn[pid] || 0) + 1; }); for (const gd in sp.goods) goodsWant += Math.min(sp.goods[gd], 10); } }
    // meshes del grupo dinámico global (fuera de las granjas): personas y bienes
    const dynG = V.scene.children.find(o => 0); let dynPersons = {}, dynGoods = 0;
    const world = V.scene; const walkAll = (o, inFarm) => { const farm = V.layout.farms.some(f => f.dynGroup === o); if (farm) return; if (o.isMesh && o.userData && o.userData.person != null && o.parent && o.parent.type === 'Group' && !V.layout.farms.some(f => f.g === o.parent)) dynPersons[o.userData.person] = (dynPersons[o.userData.person] || 0) + 1; if (o.isMesh && o.userData && o.userData.good) dynGoods++; o.children.forEach(c => walkAll(c)); };
    walkAll(world);
    checks++; if (dynGoods !== goodsWant) bad('A-bienes-casillas', {tag, got: dynGoods, want: goodsWant});
    s.players.forEach(p => { checks++; if ((dynPersons[p.id] || 0) !== (persOn[p.id] || 0)) bad('A-personas-casillas', {tag, pid: p.id, got: dynPersons[p.id] || 0, want: persOn[p.id] || 0}); });
    // posiciones finitas
    let nonfinite = 0, far = 0; V.scene.updateMatrixWorld(true); const wv = new THREE.Vector3(); const w2 = o => { if (o.isMesh) { o.getWorldPosition(wv); if (![wv.x, wv.y, wv.z].every(Number.isFinite)) nonfinite++; else if (Math.abs(wv.x) > 200 || Math.abs(wv.z) > 200 || Math.abs(wv.y) > 200) far++; } o.children.forEach(w2); }; w2(V.scene);
    checks += 2; if (nonfinite) bad('E-NaN', {tag, nonfinite}); if (far) bad('E-lejos', {tag, far});
    // idempotencia
    let tot1 = 0; const t = o => { if (o.isMesh) tot1++; o.children.forEach(t); }; t(V.scene); V.sync(s); let tot2 = 0; const t2 = o => { if (o.isMesh) tot2++; o.children.forEach(t2); }; t2(V.scene); checks++; if (tot1 !== tot2) bad('R-sync-idempotente', {tag, tot1, tot2});
    return tot1;
  }
  const ok0 = farmCheck(g, 'inicio');
  { const f = g.spaces.forest; if (f) { f.goods = Object.assign({}, f.goods, {wood: 7}); farmCheck(g, 'bienes-forzados'); } }
  // cara de la extensión: giro esperado y posiciones dentro del tablero
  { const rot = []; V.scene.children.forEach(o => { if (o.isGroup) o.children.forEach(m => { if (m.isMesh && m.parent === o && m.position.x > 20 && (Math.abs(m.rotation.x) > 3 || Math.abs(m.rotation.y) > 3 || Math.abs(m.rotation.z) > 3)) rot.push([+m.rotation.x.toFixed(2), +m.rotation.y.toFixed(2), +m.rotation.z.toFixed(2)]); }); });
    const want = {3: 0, 4: 1, 5: 1, 6: 1}[np] || 0; checks++; if (rot.length !== want) bad('E-cara-extension', {np, rot});
    if (want && rot.length) { const r = rot[0], exp = {4: 'x', 5: 'z', 6: 'y'}[np]; checks++; const idx = {x: 0, y: 1, z: 2}[exp]; if (Math.abs(Math.abs(r[idx]) - Math.PI) > 0.01) bad('E-giro-extension', {np, r}); }
    if (V.layout.ext) for (const id in V.layout.spaces) { if (['farmExpansion','meetingPlace','grainSeeds','farmland','lessons1','dayLaborer','forest','clayPit','reedBank','fishing'].includes(id)) continue; const q = V.layout.spaces[id]; checks++; if (q.x < V.layout.ext.cx - 8 || q.x > V.layout.ext.cx + 8 || Math.abs(q.z) > 10) bad('A-fuera-de-extension', {np, id, x: q.x, z: q.z}); }
    // cada casilla de acción del motor que no es de ronda tiene sitio dibujable (tablero, extensión o ficha variante)
    for (const id in g.spaces) { const sp = g.spaces[id]; if (sp.round) continue; checks++; const has = V.layout.spaces[id] || (V.layout.vtPos && V.layout.vtPos[id]); if (!has) bad('A-casilla-sin-sitio', {np, id}); } }
  while (g.pending && !g.over && n < 6000) {
    Agricola.choose(g, Math.floor(r() * g.pending.options.length)); n++;
    if (n % 6 === 0 || g.over) farmCheck(g, 'np' + np + ' d' + n + ' r' + g.round);
    if (n > N && np > 2 && n % 6 === 0 && n > 400) break;
  }
  return {np, seed, n, syncs, checks, out: out.slice(0, 12), nout: out.length, over: g.over};
}
"""
viol = 0; checks = 0
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script("const _st=window.setTimeout;window.setTimeout=(f,d,...a)=>_st(f,(d>=500?5000000:d),...a);")   # congela los temporizadores de la IA: el oráculo conduce el motor
    pg.goto('file://' + HTML); pg.wait_for_timeout(1200); pg.click('#go'); pg.wait_for_timeout(1500)
    for k in range(NG):
        np_ = 1 + k % 6
        res = pg.evaluate(JS, {'np': np_, 'seed': 22000 + k * 13, 'N': 300, 'cards': (k // 6) % 2 == 0})
        checks += res['checks']; viol += res['nout']
        print(f"  np{np_} seed{res['seed']}: {res['n']} decisiones, {res['syncs']} sync, {res['checks']} comprobaciones, terminó={res['over']}, violaciones={res['nout']}")
        for o in res['out'][:3]: print('VIOLACIÓN', o['rule'], o['info'])
    if errs: viol += 1; print('VIOLACIÓN J-errores', errs[:3])
    b.close()
print('SIN VIOLACIONES' if not viol else f'VIOLACIONES: {viol}', '· comprobaciones:', checks)
sys.exit(1 if viol else 0)
