import json,sys,base64,os
W='/home/claude/work/'
import sys
Q=sys.argv[1] if len(sys.argv)>1 else 'lite'
assets={'tex':{}, 'obj':{}}
d=W+'web/assets_'+Q+'/'
for fn in os.listdir(d):
    n,e=os.path.splitext(fn)
    if e=='.jpg': assets['tex'][n]='data:image/jpeg;base64,'+base64.b64encode(open(d+fn,'rb').read()).decode()
    elif e=='.obj': assets['obj'][n]=open(d+fn,errors='ignore').read()
wj=json.load(open(W+'ai/weights_state.json'))
snap=wj.get('snap') or {}
w=wj['w']
WEIGHTS={'easy':snap.get('easy',w),'medium':snap.get('medium',w),'hard':w}
js=''.join(open(W+'web/js/'+f).read()+'\n' for f in ['three.min.js','scene3d.js'])
eng=''.join(open(W+'src/'+f).read()+'\n' for f in ['engine.js','cards_minor_data.js','cards_occ_data.js','cards.js','cards_minor_fx.js','cards_occ_fx.js','ai.js'])
app=open(W+'web/js/app.js').read()
html='<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><style>html,body{margin:0;height:100%;background:#222;overflow:hidden}canvas{width:100vw;height:100vh;display:block;touch-action:none}</style></head><body><canvas id="c"></canvas><div id="ui"></div><script>var module=undefined;</script><script>'+js+'</script><script>'+eng+'</script><script>var ASSETS='+json.dumps(assets)+';var WEIGHTS='+json.dumps(WEIGHTS)+';var CV0='+json.dumps(json.load(open(W+'ai/cardvals.json'))['cv'])+';var CARDIMG='+open('/tmp/cardimgs.json').read()+';</script><script>'+app+'</script></body></html>'
open('/tmp/full.html' if Q=='lite' else '/tmp/full_hq.html','w').write(html);print(len(html)/1e6,'MB')
