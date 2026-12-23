import { chromium } from "@playwright/test";
const O="scan/out-tuong-tac/guest/",B="http://localhost:5180";
const b=await chromium.launch();
for(const [v,w,h] of [["m390",390,844],["d1280",1280,800],["m360",360,640]]){
 const c=await b.newContext({viewport:{width:w,height:h},isMobile:v[0]=="m",hasTouch:v[0]=="m",locale:"vi-VN"});const p=await c.newPage();
 const go=async r=>{await p.goto(B+r);await p.waitForTimeout(1500)};
 // chan moi POST de khong ghi du lieu
 await p.route("**/api/**",r=>r.request().method()==="GET"?r.continue():r.fulfill({status:200,contentType:"application/json",body:JSON.stringify({success:true,message:"Nếu email tồn tại, mã đã được gửi."})}));
 await go("/clan-register");await p.fill("input[name=clan_name]","Dòng họ Nguyễn Phúc Khánh");await p.locator("button[type=submit]").click();await p.waitForTimeout(500);
 await p.screenshot({path:O+v+"_clan_b2.png"});
 console.log(v,"clan b2",await p.evaluate(()=>{const c=document.querySelector(".clan-register-container").getBoundingClientRect(),k=document.querySelector(".back-btn").getBoundingClientRect(),q=document.querySelector(".clan-register-container");return{card:[c.top|0,c.bottom|0],back:[k.top|0,k.bottom|0,k.left|0,k.right|0],cardLeft:c.left|0,sh:q.scrollHeight,ch:q.clientHeight,doc:document.documentElement.scrollHeight}}));
 await p.evaluate(()=>{document.querySelector("form").noValidate=true;});await p.locator("button[type=submit]").scrollIntoViewIfNeeded();await p.locator("button[type=submit]").click();await p.waitForTimeout(500);
 console.log(v,"clan b2 loi",await p.locator(".error-box").boundingBox());await p.screenshot({path:O+v+"_clan_b2_loi.png"});
 await go("/forgot");await p.fill("input[type=email]","a@example.com");await p.locator("button[type=submit]").click();await p.waitForTimeout(900);await p.screenshot({path:O+v+"_forgot_b2.png"});
 await go("/invite/accept?token=khong-hop-le");await p.screenshot({path:O+v+"_invite_token_sai.png"});
 await go("/register");console.log(v,"nut dong x tieu de",await p.evaluate(()=>{const r=document.createRange();r.selectNodeContents(document.querySelector("#register-title"));const a=r.getBoundingClientRect(),x=document.querySelector(".register-close-btn").getBoundingClientRect();return{chuPhai:a.right|0,nutTrai:x.left|0,nut:[x.width|0,x.height|0]}}));
 await go("/");await p.locator(".nav-btn-login").click();await p.waitForTimeout(400);console.log(v,"hop login x",await p.evaluate(()=>{const r=document.createRange();r.selectNodeContents(document.querySelector(".auth-modal-header h2"));const a=r.getBoundingClientRect(),x=document.querySelector(".auth-modal-close").getBoundingClientRect();return{chuPhai:a.right|0,chuTop:a.top|0,nutTrai:x.left|0,nut:[x.width|0,x.height|0,x.top|0]}}));
 if(v=="d1280"){await go("/login");const s=await c.newCDPSession(p);await s.send("DOM.enable");await s.send("CSS.enable");const {root}=await s.send("DOM.getDocument");for(const q of [".login-header h2"]){const {nodeId}=await s.send("DOM.querySelector",{nodeId:root.nodeId,selector:q});console.log(q,JSON.stringify((await s.send("CSS.getPlatformFontsForNode",{nodeId})).fonts))}
  await go("/");const {root:r2}=await s.send("DOM.getDocument");const {nodeId}=await s.send("DOM.querySelector",{nodeId:r2.nodeId,selector:".hero-left h1"});console.log("hero",JSON.stringify((await s.send("CSS.getPlatformFontsForNode",{nodeId})).fonts))}
 await c.close();
}
await b.close();
