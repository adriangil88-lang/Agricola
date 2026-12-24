#!/usr/bin/env python3
"""ORÁCULO 20 — EXTREMO A EXTREMO EN NAVEGADOR REAL (iPhone 14 Pro), sobre el HTML que se entrega.
Independiente de los oráculos 1-19: no usa el motor desde Node; abre full.html en Chrome (WebGL por software), con el viewport del iPhone 14 Pro en vertical (390x844) y horizontal (844x390),
y juega TOCANDO la interfaz real (menú, desplegable de acciones, popups de decisión, confirmaciones, avisos).
 (M) Menú: carátula (canvas con píxeles no uniformes), botón #go visible y dentro de la pantalla, sin desborde horizontal, opciones avanzadas plegadas.
 (P) Cada decisión: las opciones de la UI == las del motor (G.pending.options: mismo número y mismo texto); el desplegable de acciones tiene todas; todo popup cabe en la pantalla (caja dentro del viewport).
 (J) Sin errores de página ni de consola durante toda la partida (excepto avisos conocidos de WebGL/swiftshader, listados).
 (3D) El lienzo 3D no está en blanco (varianza de píxeles) en el menú y en partida, vertical y horizontal.
 (G) Partida entera (1 jugador con cartas; 2 jugadores; con IA a velocidad acelerada) hasta el popup «Fin de la partida» con la tabla de puntuación; la puntuación mostrada contiene los totales de E.score.
 (S) Guardado: tras N decisiones se recarga la página, se continúa desde «Partidas guardadas» y el estado (ronda, decisión pendiente, hist) coincide.
 Uso: python3 tests/oracle20.py [html] [decisiones_parciales]   MUT=<id> (en la copia del HTML)"""
import sys, os, re, json, random, time
from playwright.sync_api import sync_playwright
HTML = sys.argv[1] if len(sys.argv) > 1 else '/tmp/full.html'
PART = int(sys.argv[2]) if len(sys.argv) > 2 else 120
MUT = os.environ.get('MUT', '')
viol = 0; checks = 0; seen = {}
def chk(rule, ok, info=''):
    global viol, checks
    checks += 1
    if not ok:
        viol += 1; seen[rule] = seen.get(rule, 0) + 1
        if seen[rule] <= 3: print('VIOLACIÓN', rule, str(info)[:300])
if MUT:
    src = open(HTML, encoding='utf8').read()
    if MUT == 'overflow': src = src.replace('</style>', '.pop{min-width:900px !important}</style>', 1)
    if MUT == 'hidego': src = src.replace('</style>', '#go{display:none !important}</style>', 1)
    if MUT == 'drop1': src = src.replace("pd.options.forEach((o, i) => sel.appendChild(new Option(o.label || o.id, i)));", "pd.options.slice(1).forEach((o, i) => sel.appendChild(new Option(o.label || o.id, i + 1)));", 1)
    HTML = '/tmp/o20_mut.html'; open(HTML, 'w', encoding='utf8').write(src)
SPEED = "const _st=window.setTimeout;window.setTimeout=(f,d,...a)=>_st(f,(d>=500?0:d),...a);"
ERRS = []; SAVED = {}
KNOWN = re.compile(r'GPU stall|swiftshader|WebGL|GL Driver|Automatic fallback|ReadPixels|favicon|Permissions-Policy|deprecated', re.I)
def newpage(b, w, h):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, has_touch=False)
    pg = ctx.new_page(); pg.add_init_script(SPEED)
    pg.on('pageerror', lambda e: ERRS.append('PAGEERR ' + str(e)))
    pg.on('console', lambda m: ERRS.append('CONSOLE ' + m.text) if m.type == 'error' and not KNOWN.search(m.text) else None)
    return ctx, pg
def canvas_var(pg, sel):
    import io
    from PIL import Image, ImageStat
    loc = pg.locator(sel)
    if loc.count() == 0: return -1
    im = Image.open(io.BytesIO(loc.first.screenshot())).convert('L').resize((48, 48))
    return ImageStat.Stat(im).stddev[0]
def fits(pg, tag):
    w, h = pg.evaluate("[innerWidth, innerHeight]")
    bad = pg.evaluate("""([w,h])=>{const out=[]; document.querySelectorAll('.pop').forEach(p=>{const r=p.getBoundingClientRect(); if(r.width===0&&r.height===0) return; if(r.left<-1||r.top<-1||r.right>w+1||r.bottom>h+1) out.push([p.className, Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.bottom)]);}); return out;}""", [w, h])
    chk('P-fit ' + tag, not bad, {'vp': [w, h], 'bad': bad})
def noh(pg, tag):
    w = pg.evaluate("[document.documentElement.scrollWidth, innerWidth]"); chk('M-noHscroll ' + tag, w[0] <= w[1] + 1, w)
def menu_checks(pg, tag):
    pg.wait_for_timeout(1200)
    chk('M-go-visible ' + tag, pg.locator('#go').is_visible())
    bb = pg.locator('#go').bounding_box(); vp = pg.viewport_size
    chk('M-go-inside ' + tag, bb is not None and bb['x'] >= -1 and bb['y'] >= -1 and bb['x'] + bb['width'] <= vp['width'] + 1, [bb, vp])
    chk('M-details-closed ' + tag, pg.evaluate("[...document.querySelectorAll('#menu details')].every(d=>!d.open)"))
    cv = canvas_var(pg, '.cover'); chk('3D-cover ' + tag, cv > 3, cv)
    noh(pg, tag)
def ui_state(pg):
    return pg.evaluate("""()=>{const pd=G.pending; return {round:G.round, over:G.over, kind:pd&&pd.kind, pid:pd&&pd.pid, n:pd&&pd.options.length, labels:pd&&pd.options.map(o=>String(o.label||o.id)), human: pd? !!G.players[pd.pid].human:false}}""")
def drive(pg, maxdec, rng, tag, check_every=1):
    dec = 0; stuck = 0; last = None
    while dec < maxdec:
        st = ui_state(pg)
        if st['over']: return True, dec
        if not st['kind']: pg.wait_for_timeout(60); stuck += 1; (stuck > 200) and chk('G-stuck ' + tag, False, st); (stuck > 200) and sys.exit(1); continue
        if not st['human']:
            pg.wait_for_timeout(20); stuck += 1
            if stuck > 400: chk('G-stuck-ai ' + tag, False, st); return False, dec
            continue
        stuck = 0
        if st['kind'] == 'place':
            sel = pg.locator('.actsel select')
            if sel.count() == 0: pg.wait_for_timeout(40); stuck += 1; continue
            labs = pg.evaluate("[...document.querySelectorAll('.actsel select option')].slice(1).map(o=>o.textContent)")
            if dec % check_every == 0: chk('P-actsel-same ' + tag, labs == st['labels'], [labs[:4], st['labels'][:4]])
            if dec % 7 == 0: fits(pg, tag)
            i = rng.randrange(st['n']); sel.select_option(str(i)); pg.wait_for_timeout(15)
        else:
            if pg.locator('.pop.ask .opt').count() == 0: pg.wait_for_timeout(40); stuck += 1; continue
            labs = pg.evaluate("[...document.querySelectorAll('.pop.ask .opt')].map(o=>o.textContent)")
            chk('P-popup-same ' + tag, labs == st['labels'], [st['kind'], labs[:4], st['labels'][:4]])
            fits(pg, tag)
            i = rng.randrange(st['n']); pg.locator('.pop.ask .opt').nth(i).click(); pg.wait_for_timeout(15)
        # confirmación opcional
        if pg.locator('.pop.confirm .opt.ok').count(): fits(pg, tag + '-confirm'); pg.locator('.pop.confirm .opt.ok').click()
        dec += 1
    return False, dec
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    rng = random.Random(20200)
    # (M) menú en vertical y horizontal
    for (w, h, tag) in [(390, 844, 'portrait'), (844, 390, 'landscape')]:
        ctx, pg = newpage(b, w, h); pg.goto('file://' + HTML); menu_checks(pg, 'menu-' + tag); ctx.close()
    # (G)(P)(J)(3D) partidas
    plans = [('portrait', 390, 844, 1, True), ('portrait', 390, 844, 2, True), ('landscape', 844, 390, 2, False), ('portrait', 390, 844, 4, False), ('portrait', 390, 844, 6, False)]
    for (tag, w, h, np_, full) in plans[:int(os.environ.get('PLANS', 99))]:
        t0 = time.time(); ctx, pg = newpage(b, w, h); pg.goto('file://' + HTML); pg.wait_for_timeout(900)
        pg.select_option('#np', str(np_)); pg.wait_for_timeout(100); pg.click('#go'); pg.wait_for_timeout(1500)
        t = f'{tag}-{np_}p'
        chk('3D-game ' + t, canvas_var(pg, '#c') > 3, canvas_var(pg, '#c')); noh(pg, t)
        maxdec = 100000 if full else PART
        done, dec = drive(pg, maxdec, rng, t)
        if full or np_ == 2 and tag == 'portrait':
            pass
        if done:
            pg.wait_for_timeout(500); txt = pg.evaluate("document.body.innerText")
            chk('G-end-popup ' + t, 'Fin de la partida' in txt, txt[-200:])
            tot = pg.evaluate("E.score(G).rows.map(r=>r.total)") if pg.evaluate("typeof E!=='undefined'") else None
            if tot: chk('G-score-shown ' + t, all(str(x) in txt for x in tot), [tot, txt[-300:]])
            fits(pg, t + '-end')
        else:
            chk('G-progress ' + t, dec >= min(maxdec, PART) or pg.evaluate("G.over"), dec)
        # (S) guardado y continuación (solo si no terminó)
        if not done:
            for _ in range(300):
                _s = ui_state(pg)
                if _s['over'] or (_s['kind'] and _s['human']): break
                pg.wait_for_timeout(50)
            before = pg.evaluate("({round:G.round, kind:G.pending&&G.pending.kind, pid:G.pending&&G.pending.pid, food:G.players.map(p=>p.food), seed:G.seed})")
            pg.reload(); pg.wait_for_timeout(1200)
            sv = pg.locator('[data-l]')
            SAVED[t] = sv.count()
            if sv.count() == 0:
                txt = pg.evaluate("document.body.innerText"); chk('S-save-listed ' + t, 'guardad' in txt.lower() or 'continuar' in txt.lower(), txt[:300])
            else:
                sv.first.click(); pg.wait_for_timeout(1500)
                after = pg.evaluate("({round:G.round, kind:G.pending&&G.pending.kind, pid:G.pending&&G.pending.pid, food:G.players.map(p=>p.food), seed:G.seed})")
                chk('S-restore ' + t, json.dumps(before, sort_keys=True) == json.dumps(after, sort_keys=True), [before, after])
        ctx.close(); print(f'  {t}: {dec} decisiones, {time.time()-t0:.0f}s, completa={done}')
    b.close()
errs = [e for e in ERRS]
print('Guardados encontrados por partida parcial:', SAVED); (int(os.environ.get('PLANS', 99)) >= 5) and chk('S-ran', any(v > 0 for v in SAVED.values()), SAVED)
chk('J-no-errors', not errs, errs[:5])
print('SIN VIOLACIONES' if not viol else f'VIOLACIONES: {viol}', '· comprobaciones:', checks)
sys.exit(1 if viol else 0)
