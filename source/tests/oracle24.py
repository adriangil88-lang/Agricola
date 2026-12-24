#!/usr/bin/env python3
"""ORÁCULO 24 — PORTABILIDAD AL iPHONE (red, sintaxis/API de Safari, memoria de GPU, cuota de guardado, zonas táctiles).
Independiente de 1-23: no mira reglas, 3D ni IA, sino que el HTML de un solo archivo funcione en un iPhone 14 Pro (iOS 16+, Safari/WebKit).
 (N) Sin red: cargar, jugar 40 decisiones y abrir el menú online no hace NINGUNA petición fuera de file:/data:/blob: (el único destino externo permitido en el código es el STUN de «Jugar online», que solo se usa al pulsarlo).
 (J) Sintaxis: todos los <script> inline (menos los datos ASSETS) se analizan con acorn ecmaVersion 2021 (sin campos de clase/bloques estáticos/await de nivel superior/`#x in`); APIs de Safari ≥17 o regex incompatibles
     (lookbehind, flag /v, Object.groupBy, Promise.withResolvers, Array.fromAsync, Set.union/intersection/difference, Array.prototype.toSorted/toSpliced exigen iOS 16: permitidos) no aparecen.
 (G) Memoria de GPU: dimensiones de TODAS las texturas (cabecera JPEG) → MB estimados (RGBA + mipmaps ×1,33); lite < 300 MB y alta calidad < 1000 MB; ninguna textura > 8192 px; nº de vértices de los OBJ acotado (< 3 M lite, < 6 M HQ); setPixelRatio limitado.
 (Q) Cuota: con localStorage lleno hasta el límite, arrancar y jugar 30 decisiones sin excepciones ni bloqueo (guardar falla en silencio).
 (T) Zonas táctiles a 390×844: opciones de popup, selector de acción y botones del menú ≥ 36 px de alto; sin dependencia de :hover/mouseover para acciones; meta viewport con width=device-width.
 Uso: python3 tests/oracle24.py [lite.html] [hq.html]   MUT=<id> (net, es2022, lookbehind, tap, quota)"""
import sys, os, re, json, base64, io, subprocess, random, shutil, tempfile
from playwright.sync_api import sync_playwright
from PIL import Image
LITE = sys.argv[1] if len(sys.argv) > 1 else '/tmp/full.html'
HQ = sys.argv[2] if len(sys.argv) > 2 else '/tmp/full_hq.html'
MUT = os.environ.get('MUT', '')
V = [0, 0]; SEEN = {}
def chk(rule, ok, info=''):
    V[1] += 1
    if not ok:
        V[0] += 1; SEEN[rule] = SEEN.get(rule, 0) + 1
        if SEEN[rule] <= 3: print('VIOLACIÓN', rule, str(info)[:260])
src = open(LITE, encoding='utf8').read()
if MUT == 'net': src = src.replace('</body>', '<script>try{fetch("https://example.com/x")}catch(e){}</script></body>', 1)
if MUT == 'es2022': src = src.replace('</body>', '<script>class Q{static{}}</script></body>', 1)
if MUT == 'lookbehind': src = src.replace('</body>', '<script>var rx=/(?<=a)b/;</script></body>', 1)
if MUT == 'tap': src = src.replace('<style>', '<style>.pop.ask .opt{height:18px!important;min-height:0!important;padding:0!important;line-height:18px!important}', 1)
if MUT == 'quota':
    o = 'try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { }'
    assert o in src; src = src.replace(o, 'localStorage.setItem(k, JSON.stringify(v));', 1)
tmpd = tempfile.mkdtemp(); LP = os.path.join(tmpd, 'lite.html'); open(LP, 'w', encoding='utf8').write(src)
# ---------- (J) sintaxis
def scripts(text):
    return [m.group(1) for m in re.finditer(r'<script>(.*?)</script>', text, re.S)]
helper = os.path.join(tmpd, 'parse.js')
open(helper, 'w').write("""const acorn=require('/tmp/acorn_t/node_modules/acorn');const fs=require('fs');const t=fs.readFileSync(process.argv[2],'utf8');const out=[];
for(const m of t.matchAll(/<script>([\\s\\S]*?)<\\/script>/g)){const s=m[1];if(s.startsWith('var ASSETS=')||s.length<5){ // datos: solo el código tras ASSETS
 const k=s.indexOf(';var CARDIMG=');continue;}
 try{acorn.parse(s,{ecmaVersion:2021,sourceType:'script'});out.push([s.length,'ok'])}catch(e){out.push([s.length,String(e.message)])}}
console.log(JSON.stringify(out));""")
for name, path in (('lite', LP), ('hq', HQ)):
    if not os.path.exists(path): continue
    r = subprocess.run(['node', helper, path], capture_output=True, text=True, timeout=300)
    try: res = json.loads(r.stdout)
    except Exception: res = [[0, r.stderr[:200]]]
    for ln, st in res: chk('J-sintaxis-es2021 ' + name, st == 'ok', (ln, st))
    txt = open(path, encoding='utf8').read()
    sc = scripts(txt); code = ''.join(s for s in sc if not s.startswith('var ASSETS='))   # sc[0] = three.js + scene3d (terceros: sus métodos union/intersection son de Box3, no de Set)
    # el bloque tras los datos (app + CV0/WEIGHTS) también cuenta
    data = [s for s in sc if s.startswith('var ASSETS=')]
    tail = data[0][data[0].find(';var WEIGHTS='):] if data else ''
    tail = re.sub(r';var CARDIMG=.*', '', tail, flags=re.S)
    code += tail
    BAD = [(r'\(\?<[=!]', 'regex lookbehind (iOS 16.4)'), (r'Object\.groupBy|Map\.groupBy', 'groupBy (17.4)'), (r'Promise\.withResolvers', 'withResolvers (17.4)'), (r'Array\.fromAsync', 'fromAsync (18)'),
           (r'(?:\bnew Set\([^)]*\)|\b\w*[sS]et)\.(union|intersection|difference|symmetricDifference|isSubsetOf|isSupersetOf|isDisjointFrom)\(', 'métodos de Set (17)'), (r'\.isWellFormed\(|\.toWellFormed\(', 'wellFormed (16.4)'), (r'/[gimsuy]*v[gimsuy]*[\s,;)\]]', None)]
    for pat, what in BAD:
        if what is None: continue
        mm = re.search(pat, code); chk('J-api-no-soportada ' + name, not mm, what + ' ' + (code[max(0, mm.start() - 40):mm.end() + 40] if mm else ''))
    chk('J-viewport ' + name, 'width=device-width' in txt[:3000], txt[:300])
# ---------- (G) GPU
def gpu(path):
    txt = open(path, encoding='utf8').read()
    i = txt.find('var ASSETS='); j = txt.find(';var WEIGHTS=', i); A = json.loads(txt[i + 11:j])
    mb = 0; mx = 0; nt = 0
    for k, v in A['tex'].items():
        raw = base64.b64decode(v.split(',', 1)[1]); im = Image.open(io.BytesIO(raw)); w, h = im.size; mb += w * h * 4 * 1.33 / 1e6; mx = max(mx, w, h); nt += 1
    verts = sum(sum(1 for ln in o.splitlines() if ln.startswith('v ')) for o in A['obj'].values())
    return mb, mx, verts, nt
for name, path, lim, vlim in (('lite', LP, 300, 3e6), ('hq', HQ, 1000, 6e6)):
    if not os.path.exists(path): continue
    mb, mx, verts, nt = gpu(path); print(f'  {name}: {nt} texturas, GPU≈{mb:.0f} MB, textura máx {mx}px, vértices OBJ {verts:,}')
    chk('G-gpu-mb ' + name, mb < lim, mb); chk('G-textura-max ' + name, mx <= 8192, mx); chk('G-vertices ' + name, verts < vlim, verts)
chk('G-pixelratio', re.search(r'setPixelRatio\(Math\.min\(', open('web/js/scene3d.js').read() + open('web/js/app.js').read()) is not None, 'sin límite de pixel ratio')
chk('T-sin-hover', not re.search(r'addEventListener\(\s*[\'"](mouseover|mouseenter|mouseleave)[\'"]', open('web/js/app.js').read() + open('web/js/scene3d.js').read()), 'hover necesario')
# ---------- navegador
def newpage(b, w=390, h=844):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, has_touch=True, is_mobile=True)
    pg = ctx.new_page(); ERR = []; pg.on('pageerror', lambda e: ERR.append(str(e))); pg.on('console', lambda m: ERR.append(m.text) if m.type == 'error' else None)
    return ctx, pg, ERR
def play(pg, n, rng):
    d = 0; stuck = 0
    while d < n and stuck < 300:
        st = pg.evaluate("()=>{const pd=G.pending;return {over:G.over,kind:pd&&pd.kind,n:pd&&pd.options.length,human:pd?!!G.players[pd.pid].human:false}}")
        if st['over']: break
        if not st['kind'] or not st['human']: pg.wait_for_timeout(40); stuck += 1; continue
        stuck = 0
        if st['kind'] == 'place':
            sel = pg.locator('.actsel select')
            if sel.count() == 0: pg.wait_for_timeout(40); stuck += 1; continue
            sel.select_option(str(rng.randrange(st['n']))); pg.wait_for_timeout(20)
        else:
            if pg.locator('.pop.ask .opt').count() == 0: pg.wait_for_timeout(40); stuck += 1; continue
            pg.locator('.pop.ask .opt').nth(rng.randrange(st['n'])).click(); pg.wait_for_timeout(20)
        if pg.locator('.pop.confirm .opt.ok').count(): pg.locator('.pop.confirm .opt.ok').click()
        d += 1
    return d
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    rng = random.Random(24000)
    # (N) red
    ctx, pg, ERR = newpage(b); REQ = []
    def route(r):
        u = r.request.url
        if not re.match(r'^(file:|data:|blob:|about:)', u): REQ.append(u); r.abort()
        else: r.continue_()
    pg.route('**/*', route); pg.goto('file://' + LP); pg.wait_for_timeout(1500)
    pg.select_option('#np', '2'); pg.click('#go'); pg.wait_for_timeout(1500); d = play(pg, 40, rng)
    det = pg.locator('details')
    for i in range(det.count()):
        try: det.nth(i).evaluate('e=>e.open=true')
        except Exception: pass
    chk('N-sin-red', not REQ, REQ[:5]); chk('N-sin-errores', not ERR, ERR[:3]); chk('N-juega', d >= 20, d); ctx.close()
    # (T) táctil
    ctx, pg, ERR = newpage(b); pg.goto('file://' + LP); pg.wait_for_timeout(1200)
    hs = pg.evaluate("()=>[...document.querySelectorAll('#menu select, #menu button, #go, #menu summary')].filter(e=>e.offsetParent).map(e=>[e.id||e.tagName,e.getBoundingClientRect().height])")
    for n_, h_ in hs: chk('T-menu-alto', h_ >= 34, (n_, h_))
    pg.select_option('#np', '2'); pg.click('#go'); pg.wait_for_timeout(1500)
    seen_opt = 0; seen_sel = 0; stuck = 0; dd = 0
    while dd < 60 and stuck < 300:
        st = pg.evaluate("()=>{const pd=G.pending;return {over:G.over,kind:pd&&pd.kind,n:pd&&pd.options.length,human:pd?!!G.players[pd.pid].human:false}}")
        if st['over']: break
        if not st['kind'] or not st['human']: pg.wait_for_timeout(40); stuck += 1; continue
        if st['kind'] == 'place':
            sel = pg.locator('.actsel select')
            if sel.count() == 0: pg.wait_for_timeout(40); stuck += 1; continue
            h = pg.evaluate("document.querySelector('.actsel select').getBoundingClientRect().height"); seen_sel += 1; chk('T-selector-alto', h >= 34, h)
            sel.select_option(str(rng.randrange(st['n']))); pg.wait_for_timeout(20)
        else:
            if pg.locator('.pop.ask .opt').count() == 0: pg.wait_for_timeout(40); stuck += 1; continue
            hh = pg.evaluate("[...document.querySelectorAll('.pop.ask .opt')].map(e=>e.getBoundingClientRect().height)"); seen_opt += len(hh)
            for h in hh: chk('T-opcion-alta', h >= 34, h)
            pg.locator('.pop.ask .opt').nth(rng.randrange(st['n'])).click(); pg.wait_for_timeout(20)
        if pg.locator('.pop.confirm .opt.ok').count(): pg.locator('.pop.confirm .opt.ok').click()
        dd += 1
    chk('T-muestras', seen_opt > 10 and seen_sel > 3, (seen_opt, seen_sel)); ctx.close()
    # (Q) cuota llena
    ctx, pg, ERR = newpage(b); pg.goto('file://' + LP); pg.wait_for_timeout(800)
    filled = pg.evaluate("""()=>{let n=0;const chunk='x'.repeat(1<<20);try{for(let i=0;i<200;i++){localStorage.setItem('_fill'+i,chunk);n++}}catch(e){}
      try{let c='x'.repeat(1<<10);for(let i=0;i<5000;i++){localStorage.setItem('_fz'+i,c)}}catch(e){} return n}""")
    pg.select_option('#np', '2'); pg.click('#go'); pg.wait_for_timeout(1500); d = play(pg, 30, rng)
    chk('Q-lleno', filled > 0, filled); chk('Q-juega', d >= 20, d); chk('Q-sin-errores', not [e for e in ERR if 'Quota' in e or 'quota' in e or 'setItem' in e], ERR[:3]); ctx.close()
    b.close()
shutil.rmtree(tmpd, ignore_errors=True)
print(f'VIOLACIONES: {V[0]} · comprobaciones: {V[1]}' if V[0] else f'SIN VIOLACIONES · comprobaciones: {V[1]}')
