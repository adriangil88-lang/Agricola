#!/usr/bin/env python3
"""ORÁCULO 33 (parte visual) — iPhone 14 Pro vertical (390x844) y horizontal (844x390) en Chromium (WebGL por software).
Mide: (1) el popup de decisión y el menú caben en pantalla; (2) ningún texto desborda horizontalmente la ventana; (3) las ventanas se arrastran (la cabecera mueve la ventana lo que se mueve el puntero);
(4) cero errores de página/consola (salvo avisos WebGL/swiftshader); (5) Agricola no usa dados: se comprueba que no hay elemento de dados (no hay tiradas que ver).
NO mide: dispositivo real, gestos táctiles reales, rendimiento, safe-area/notch real, Safari/WebKit. Uso: python3 tests/oracle33_visual.py [html]"""
import sys
from playwright.sync_api import sync_playwright
HTML = sys.argv[1] if len(sys.argv) > 1 else '/tmp/full_hq.html'
viol = 0; checks = 0
def chk(r, ok, info=''):
    global viol, checks
    checks += 1
    if not ok: viol += 1; print('VIOLACIÓN', r, str(info)[:250])
IGN = ('swiftshader', 'WebGL', 'GPU stall', 'GL Driver', 'gpu')
with sync_playwright() as pw:
    br = pw.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    for tag, (w, h) in {'vertical': (390, 844), 'horizontal': (844, 390)}.items():
        ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=3, is_mobile=True, has_touch=True)
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and not any(k in m.text for k in IGN) else None)
        pg.goto('file://' + HTML); pg.wait_for_timeout(2500)
        chk('menu-sin-desborde-' + tag, pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), pg.evaluate("[document.documentElement.scrollWidth, window.innerWidth]"))
        chk('go-visible-' + tag, pg.locator('#go').is_visible())
        pg.locator('#go').click(); pg.wait_for_timeout(3500)
        # elegir acciones hasta que salga una ventana de decisión (p. ej. Farm Expansion / Fencing / Farmland)
        for k in range(1, 12):
            if pg.locator('.pop').count(): break
            if pg.locator('.actsel select').count() == 0: pg.wait_for_timeout(500); continue
            labs = pg.evaluate("[...document.querySelectorAll('.actsel select option')].slice(1).map(o=>o.textContent)")
            pick = next((i for i, l in enumerate(labs) if any(w in l for w in ('Farmland', 'Fencing', 'Expansion', 'Cultivation', 'Utilization', 'Redevelopment', 'Sheep', 'Meeting'))), 0)
            pg.locator('.actsel select').select_option(str(pick)); pg.wait_for_timeout(900)
        chk('hay-popup-de-decision-' + tag, pg.locator('.pop').count() > 0)
        fit = pg.evaluate("""([w,h])=>{const o=[];document.querySelectorAll('.pop').forEach(p=>{const r=p.getBoundingClientRect(); if(!r.width) return; if(r.left<-1||r.top<-1||r.right>w+1||r.bottom>h+1) o.push([p.className,r.left|0,r.top|0,r.right|0,r.bottom|0]);}); return o}""", [w, h])
        chk('popups-caben-' + tag, not fit, fit)
        # texto que se sale de su ventana
        ov = pg.evaluate("""()=>{const o=[];document.querySelectorAll('.pop *').forEach(e=>{const p=e.closest('.pop');const a=e.getBoundingClientRect(),b=p.getBoundingClientRect(); if(a.width&&a.right>b.right+2&&getComputedStyle(e).position!=='absolute') o.push(e.tagName+':'+(e.textContent||'').slice(0,20));}); return o.slice(0,5)}""")
        chk('texto-dentro-de-ventana-' + tag, not ov, ov)
        # arrastre
        if pg.locator('.pophead').count():
            hd = pg.locator('.pophead').first; b0 = hd.bounding_box(); p0 = pg.locator('.pop').first.bounding_box()
            dx, dy = (-30, 20)
            pg.mouse.move(b0['x'] + 20, b0['y'] + b0['height'] / 2); pg.mouse.down(); pg.mouse.move(b0['x'] + 20 + dx / 2, b0['y'] + b0['height'] / 2 + dy / 2); pg.mouse.move(b0['x'] + 20 + dx, b0['y'] + b0['height'] / 2 + dy); pg.mouse.up(); pg.wait_for_timeout(200)
            p1 = pg.locator('.pop').first.bounding_box()
            chk('arrastre-mueve-la-ventana-' + tag, abs((p1['x'] - p0['x']) - dx) <= 3 and abs((p1['y'] - p0['y']) - dy) <= 3, [p0, p1])
        chk('sin-dados-' + tag, pg.locator('.dice, #dice, [class*=dado]').count() == 0)
        chk('sin-errores-consola-' + tag, not errs, errs[:3])
        pg.screenshot(path='/tmp/o33_' + tag + '.png')
        ctx.close()
    br.close()
print(f'ORÁCULO 33 visual: {checks} comprobaciones, ' + ('SIN VIOLACIONES' if not viol else f'{viol} VIOLACIONES'))
sys.exit(1 if viol else 0)
