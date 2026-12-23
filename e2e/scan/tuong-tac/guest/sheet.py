import sys,os
from PIL import Image
P="home tinh_nang loi_ich tin_tuc huong_dan privacy_policy terms delete_data login register clan_register forgot waiting account_disabled invite_accept trang_khong_co".split()
def load(s,p): return Image.open(f"out/{s}/guest/{p}.png").convert("RGB")
def sheet(imgs,out,H=1500):
    # imgs: (image,width); split tall to columns
    cols=[]
    for im,w in imgs:
        im=im.resize((w,int(im.height*w/im.width)))
        for y in range(0,im.height,H): cols.append(im.crop((0,y,w,min(im.height,y+H))))
    W=sum(c.width+12 for c in cols); s=Image.new("RGB",(W,max(c.height for c in cols)),"magenta"); x=0
    for c in cols: s.paste(c,(x,0)); x+=c.width+12
    s.save(out); print(out,s.size)
O="out-tuong-tac/guest/sheets/"
for s,w in (("m390",390),("t768",560),("l1024",760),("d1280",900)):
    for p in P[:5]: sheet([(load(s,p),w)],f"{O}{s}_{p}.png",1300)
for s,w in (("m390",330),("t768",450),("l1024",600),("d1280",640)):
    for i,g in enumerate((P[5:8],P[8:12],P[12:])): sheet([(load(s,p),w) for p in g],f"{O}{s}_g{i}.png",1300)
