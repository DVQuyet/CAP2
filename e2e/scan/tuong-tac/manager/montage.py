import sys
from PIL import Image
# out scale files...
out,scale=sys.argv[1],float(sys.argv[2])
H=int(sys.argv[3])
ims=[]
for f in sys.argv[4:]:
    im=Image.open(f).convert("RGB"); im=im.resize((int(im.width*scale),int(im.height*scale)))
    for y in range(0,im.height,H): ims.append(im.crop((0,y,im.width,min(im.height,y+H))))
W=sum(i.width+8 for i in ims); c=Image.new("RGB",(W,H),"red"); x=0
for i in ims: c.paste(i,(x,0)); x+=i.width+8
c.save(out); print(out,c.size)
