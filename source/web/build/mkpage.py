# build a test page that loads assets from files (lite) and renders a random game state
import base64, os, json, sys
W='/home/claude/work/'
assets={'tex':{}, 'obj':{}}
d=W+'web/assets_lite/'
for f in os.listdir(d):
    n,e=os.path.splitext(f)
    if e=='.jpg': assets['tex'][n]='data:image/jpeg;base64,'+base64.b64encode(open(d+f,'rb').read()).decode()
    elif e=='.obj': assets['obj'][n]=open(d+f,errors='ignore').read()
js=''.join(open(W+'web/js/'+f).read()+'\n' for f in ['three.min.js','scene3d.js'])
eng=''.join(open(W+'src/'+f).read()+'\n' for f in ['engine.js','cards_minor_data.js','cards_occ_data.js','cards.js','cards_minor_fx.js','cards_occ_fx.js'])
html=f'''<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{{margin:0;height:100%;background:#222}}canvas{{width:100vw;height:100vh;display:block}}</style></head><body><canvas id="c"></canvas>
<script>var module=undefined;</script><script>{js}</script><script>{eng}</script>
<script>
var ASSETS={json.dumps(assets)};
var NP={sys.argv[1] if len(sys.argv)>1 else 4};
var s=AgricolaCards.newGame({{players:Array.from({{length:NP}},function(_,i){{return {{name:'P'+i}}}}),seed:5,settings:{{notices:false}}}});
Agricola.run(s);
var n=0;while(s.pending&&n++<{sys.argv[2] if len(sys.argv)>2 else 60}){{var o=s.pending.options;Agricola.choose(s,Math.floor(Math.random()*o.length));}}
var v=Scene3D.create(document.getElementById('c'),ASSETS,{{preserve:true}});
v.resize();v.sync(s);window.V=v;window.S=s;
function loop(){{v.render()}}loop();setTimeout(function(){{loop();document.title='ready'}},1500);
</script></body></html>'''
open('/tmp/test3d.html','w').write(html); print(len(html)/1e6,'MB')
