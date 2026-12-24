#!/usr/bin/env python3
"""Genera la carpeta de GitHub Pages (PWA offline + autoactualización) a partir de las builds.
Uso: python3 tools/mkpwa.py LITE_HTML HQ_HTML SALIDA
 - SALIDA/index.html (lite, iPhone/iPad) y SALIDA/hq/index.html (máxima calidad, escritorio), cada uno con su sw.js, manifest e iconos.
 - La versión del service worker es el hash del contenido: cambia sola en CADA build distinta (sin tocar nada a mano) → la app instalada detecta la versión nueva,
   la descarga en segundo plano y muestra «Hay una versión nueva · Actualizar» (nunca recarga sola a mitad de partida)."""
import sys, os, hashlib, json, shutil
from PIL import Image, ImageDraw
lite, hq, out = sys.argv[1:4]
HOOK_HEAD = '<link rel="manifest" href="manifest.webmanifest"><meta name="theme-color" content="#3b2a1a"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><link rel="apple-touch-icon" href="icon-192.png">'
HOOK_BODY = r"""<style>#updBar,#offBar{position:fixed;left:8px;right:8px;z-index:99999;display:none;align-items:center;gap:10px;padding:10px 12px;border-radius:14px;background:#3b2a1a;color:#ffe9c4;border:1px solid #c89b4a;font:15px system-ui,sans-serif;box-shadow:0 6px 20px #0008}#updBar{bottom:calc(env(safe-area-inset-bottom) + 8px)}#offBar{top:calc(env(safe-area-inset-top) + 8px)}#updBar b{flex:1}#updBar button{background:#e08a2b;color:#2a1a08;border:0;border-radius:10px;padding:8px 14px;font-weight:700}#updBar span,#offBar span{padding:4px 8px;cursor:pointer}</style>
<div id="updBar"><b>Hay una versión nueva</b><button id="updGo">Actualizar</button><span id="updX">✕</span></div><div id="offBar"><b id="offTxt" style="flex:1"></b><span id="offX">✕</span></div>
<script>(function(){if(!('serviceWorker' in navigator))return;
var hadCtl=!!navigator.serviceWorker.controller,$=function(i){return document.getElementById(i)};
function off(t){$('offTxt').textContent=t;$('offBar').style.display='flex';setTimeout(function(){$('offBar').style.display='none'},6000)}
$('offX').onclick=function(){$('offBar').style.display='none'};$('updX').onclick=function(){$('updBar').style.display='none'};$('updGo').onclick=function(){location.reload()};
navigator.serviceWorker.addEventListener('controllerchange',function(){if(hadCtl)$('updBar').style.display='flex';hadCtl=true});
navigator.serviceWorker.addEventListener('message',function(e){if(e.data&&e.data.t==='ready')off('Instalación completa: ya puedes jugar sin conexión')});
window.addEventListener('offline',function(){off('Sin conexión: se puede seguir jugando contra la IA')});
navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(function(reg){var up=function(){try{reg.update()}catch(e){}};
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')up()});window.addEventListener('pageshow',up);setInterval(up,30*60*1000)}).catch(function(){})})();</script>"""
def sw(v, files):
    return f"""'use strict';
const V='agricola-{v}', FILES={json.dumps(files)};
self.addEventListener('install',e=>{{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))}});
self.addEventListener('activate',e=>{{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('agricola-')&&k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()).then(()=>self.clients.matchAll()).then(cs=>cs.forEach(c=>c.postMessage({{t:'ready'}}))))}});
self.addEventListener('fetch',e=>{{if(e.request.method!=='GET')return;e.respondWith(caches.match(e.request,{{ignoreSearch:true}}).then(r=>r||fetch(e.request).catch(()=>e.request.mode==='navigate'?caches.match('index.html'):Response.error())))}});
"""
def icon(path, n):
    im = Image.new('RGB', (n, n), '#3b2a1a'); d = ImageDraw.Draw(im); m = n // 8
    d.rounded_rectangle([m, m, n - m, n - m], radius=n // 6, fill='#6fa03a', outline='#e0b25a', width=max(2, n // 40))
    for k in range(5):  # espigas de trigo
        x = n * (0.28 + 0.11 * k); d.line([x, n * 0.78, x, n * 0.36], fill='#fff0c0', width=max(2, n // 48))
        for j in range(4): y = n * (0.36 + 0.07 * j); d.ellipse([x - n * 0.035, y - n * 0.03, x + n * 0.035, y + n * 0.03], fill='#e9b44c')
    im.save(path)
def build(src, dst, name):
    os.makedirs(dst, exist_ok=True); html = open(src, encoding='utf8').read()
    html = html.replace('<head>', '<head>' + HOOK_HEAD, 1).replace('</body>', HOOK_BODY + '</body>', 1)
    assert 'manifest.webmanifest' in html and 'updBar' in html
    open(os.path.join(dst, 'index.html'), 'w', encoding='utf8').write(html)
    icon(os.path.join(dst, 'icon-192.png'), 192); icon(os.path.join(dst, 'icon-512.png'), 512)
    json.dump({'name': name, 'short_name': 'Agricola', 'start_url': './', 'scope': './', 'display': 'fullscreen', 'orientation': 'any', 'background_color': '#3b2a1a', 'theme_color': '#3b2a1a',
               'icons': [{'src': 'icon-192.png', 'sizes': '192x192', 'type': 'image/png'}, {'src': 'icon-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'any maskable'}]}, open(os.path.join(dst, 'manifest.webmanifest'), 'w'), ensure_ascii=False)
    h = hashlib.sha1(); [h.update(open(os.path.join(dst, f), 'rb').read()) for f in ['index.html', 'manifest.webmanifest', 'icon-192.png']]
    v = h.hexdigest()[:10]; open(os.path.join(dst, 'sw.js'), 'w').write(sw(v, ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'])); return v
os.makedirs(out, exist_ok=True)
v1 = build(lite, out, 'Agricola digital'); v2 = build(hq, os.path.join(out, 'hq'), 'Agricola digital HQ')
open(os.path.join(out, '.nojekyll'), 'w').write('')
print('lite', v1, 'hq', v2)
