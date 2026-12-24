import sys, json, subprocess, os
from PIL import Image
decks={'minor':('074',10,6),'occA':('076',10,5),'occB':('078',10,5),'misc1':('080',10,2),'misc2':('081',8,2)}
out='/home/claude/work/cards'
res={}
for name,(f,cols,rows) in decks.items():
    im=Image.open(f'/home/claude/work/mod/img/{f}.bin').convert('RGB')
    W,H=im.size; cw,ch=W//cols,H//rows
    for r in range(rows):
        for c in range(cols):
            i=r*cols+c
            card=im.crop((c*cw,r*ch,(c+1)*cw,(r+1)*ch))
            if sum(card.resize((8,8)).convert('L').getdata())<300: continue
            p=f'{out}/{name}_{i:02d}.png'; card.save(p)
            t=subprocess.run(['tesseract',p,'-','--psm','6','-l','eng'],capture_output=True,text=True).stdout
            res[f'{name}_{i:02d}']=' '.join(t.split())
    json.dump(res,open('/home/claude/work/ocr/cards_ocr.json','w'),ensure_ascii=False,indent=1)
    print(name,len(res),flush=True)
