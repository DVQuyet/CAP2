import os
from PIL import Image
O="sheets/"
def row(names,out,w,maxh=1500):
    ims=[]
    for n in names:
        if not os.path.exists(n+".png"): print("thieu",n);continue
        im=Image.open(n+".png").convert("RGB"); im=im.resize((w,int(im.height*w/im.width))).crop((0,0,w,min(maxh,int(im.height*w/im.width)))); ims.append(im)
    s=Image.new("RGB",(sum(i.width+10 for i in ims),max(i.height for i in ims)),"magenta");x=0
    for i in ims: s.paste(i,(x,0));x+=i.width+10
    s.save(O+out+".png")
A=["login_trong","login_loi","login_sai","register_trong","register_loi","register_cuoi","register_dieu_khoan"]
C=["clan_trong","clan_loi","forgot_trong","hop_dang_nhap","hop_dang_ky","neo_tu_trang_khac","footer_sang_terms"]
E=["en_","en_tinh_nang","en_loi_ich","en_tin_tuc","en_huong_dan","en_privacy_policy"]
F=["en_login","en_register","en_clan_register","en_forgot","en_account_disabled","en_invite_accept","en_khong_co"]
for v,w,ch in (("m390",330,7),("d1280",800,3)):
    for k,L in (("A",A),("C",C),("E",E),("F",F)):
        for i in range(0,len(L),ch): row([f"{v}_{n}" for n in L[i:i+ch]],f"tt_{v}_{k}{i//ch}",w)
row(["t768_en_","t768_en_register","t768_doi_trang_giu_cuon","t768_hop_dang_nhap"],"tt_t768",480)
row(["m390_faq","m390_en_home_full","m390_doi_trang_giu_cuon","m390_tin_tuc_o_email"],"tt_faq_m",390,1600)
