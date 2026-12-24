import glob,os,sys
from PIL import Image, ImageDraw
pref=sys.argv[1]; start=int(sys.argv[2]); n=int(sys.argv[3]); out=sys.argv[4]
files=sorted(glob.glob(f'cards/{pref}_*.png'))[start:start+n]
cols=5; W=330
ims=[]
for f in files:
    im=Image.open(f).convert('RGB'); w,h=im.size
    c=im.crop((0,0,w,int(h*float(sys.argv[5]) if len(sys.argv)>5 else int(h*.62)))); c=c.resize((W,int(W*c.size[1]/w)))
    d=ImageDraw.Draw(c); d.rectangle((0,0,80,14),fill='black'); d.text((3,1),os.path.basename(f)[:-4],fill='white'); ims.append(c)
hh=ims[0].size[1]; rows=(len(ims)+cols-1)//cols
S=Image.new('RGB',(cols*W,rows*hh),'white')
for i,im in enumerate(ims): S.paste(im,((i%cols)*W,(i//cols)*hh))
S.save(out); print(out,S.size,len(files))
