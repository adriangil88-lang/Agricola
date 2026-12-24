import json,subprocess,base64,io
from PIL import Image
W='/home/claude/work/'
info=json.loads(subprocess.check_output(['node','-e',"const C=require('./src/cards.js');console.log(JSON.stringify(Object.values(C.INFO).map(x=>({id:x.id,f:x.kind=='minor'?'minor_'+String(x.i).padStart(2,'0'):x.deck+'_'+String(x.idx).padStart(2,'0')}))))"],cwd=W))
out={}
for c in info:
    try: im=Image.open(W+'cards/'+c['f']+'.png').convert('RGB')
    except Exception as e: continue
    im=im.resize((200,312)); b=io.BytesIO(); im.save(b,'JPEG',quality=72); out[c['id']]='data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode()
json.dump(out,open('/tmp/cardimgs.json','w')); print(len(out),sum(map(len,out.values()))/1e6)
