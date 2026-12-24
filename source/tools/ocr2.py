import json, subprocess, glob, os
from PIL import Image, ImageOps
res={}
for p in sorted(glob.glob('/home/claude/work/cards/*.png')):
    k=os.path.basename(p)[:-4]
    im=Image.open(p).convert('L'); w,h=im.size
    title=im.crop((int(w*.12),0,int(w*.86),int(h*.13)))
    body=im.crop((int(w*.06),int(h*.60),int(w*.94),int(h*.97)))
    out=[]
    for part,psm in ((title,'7'),(body,'6')):
        part=part.resize((part.size[0]*2,part.size[1]*2),Image.LANCZOS)
        part=ImageOps.autocontrast(part)
        t=subprocess.run(['tesseract','stdin','-','--psm',psm],input=None,capture_output=True) if False else None
        part.save('/tmp/_o.png')
        t=subprocess.run(['tesseract','/tmp/_o.png','-','--psm',psm],capture_output=True,text=True).stdout
        out.append(' '.join(t.split()))
    res[k]={'title':out[0],'text':out[1]}
json.dump(res,open('/home/claude/work/ocr/cards_ocr2.json','w'),ensure_ascii=False,indent=1)
print('done',len(res))
