import { chromium } from "@playwright/test"; import fs from "node:fs";
const acc=JSON.parse(fs.readFileSync(new URL("../../../accounts.json",import.meta.url)));
const OUT=new URL("../../out-tuong-tac/manager/",import.meta.url).pathname.replace(/^\/(\w:)/,"$1");
const VPS={m390:[390,844],t768:[768,1024],d1280:[1280,800],l1024:[1024,768]};
const only=(process.env.VP||"m390,t768,d1280").split(",");
const b=await chromium.launch(); let state;
for(const vp of only){ const [width,height]=VPS[vp]; const mob=vp!=="d1280"&&vp!=="l1024";
 const ctx=await b.newContext({viewport:{width,height},baseURL:"http://localhost:5180",locale:"vi-VN",isMobile:mob,hasTouch:mob,storageState:state});
 const p=await ctx.newPage(); p.setDefaultTimeout(5000);
 if(!state){await p.goto("/login"); await p.fill('input[name="email"]',acc.manager.email); await p.fill('input[name="password"]',acc.password); await p.click('button[type="submit"]'); try{await p.waitForURL(/manager\/dashboard/,{timeout:30000})}catch(e){await p.screenshot({path:OUT+"login_loi.png"});throw e}; state=await ctx.storageState();}
 // chặn mọi lệnh ghi
 await ctx.route("**/api/**",r=>r.request().method()==="GET"?r.continue():(console.log("  CHẶN",r.request().method(),r.request().url().slice(21)),r.abort()));
 p.on("pageerror",e=>console.log("  PAGEERR",e.message.slice(0,150)));
 const shot=n=>p.screenshot({path:`${OUT}${vp}_${n}.png`});
 const go=async u=>{await p.goto(u);await p.waitForLoadState("networkidle").catch(()=>{});await p.waitForTimeout(600)};
 const geo=async(n,sel)=>{await p.addStyleTag({content:"*{scroll-behavior:auto!important}"});const g=await p.evaluate(sel=>{const e=[...document.querySelectorAll(sel)].filter(x=>x.getBoundingClientRect().width).pop();if(!e)return"KHÔNG THẤY "+sel;
   const R=x=>{const r=x.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round).join(",")};
   const anc=[];for(let q=e.parentElement;q;q=q.parentElement)anc.push(q);const scr=[...anc,e,...e.querySelectorAll("*")].filter(x=>/(auto|scroll)/.test(getComputedStyle(x).overflowY)&&x.scrollHeight>x.clientHeight+4).map(x=>x.className.toString().slice(0,40)+":"+x.clientHeight+"/"+x.scrollHeight);
   const ox=[e,...e.querySelectorAll("*")].filter(x=>x.scrollWidth>x.clientWidth+2&&x.clientWidth>40&&!/SPAN|INPUT|SELECT/.test(x.tagName)).slice(0,4).map(x=>x.className.toString().slice(0,40)+":"+x.clientWidth+"/"+x.scrollWidth+":"+getComputedStyle(x).overflowX);
   const bad=[];for(const c of e.querySelectorAll("button,input,select,textarea,a[href]")){if(c.disabled||c.type==="file"||c.type==="hidden")continue;c.scrollIntoView({block:"nearest"});const r=c.getBoundingClientRect();if(!r.width)continue;const t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);if(!t||!(t===c||c.contains(t)||t.contains(c)||t.closest("label")?.contains(c)))bad.push((c.getAttribute("aria-label")||c.innerText||c.name||c.className||"").trim().slice(0,30)+"@"+R(c)+" bởi "+(t?(t.className+"").slice(0,40):"ngoài màn"))}
   return JSON.stringify({hop:R(e),cuon:scr,tranNgang:ox,khongVoiToi:bad,trang:document.documentElement.scrollWidth+"/"+innerWidth})},sel);console.log(vp,n,g)};
 const step=async(n,f)=>{try{await f()}catch(e){console.log(vp,n,"LỖI",e.message.split("\n").slice(0,3).join(" | "));await shot(n+"_loi").catch(()=>{})}};
 const btn=(re,i=0)=>p.locator("main button:visible",{hasText:re}).nth(i);
 const dlg=async(n,sel,open)=>step(n,async()=>{await open();await p.waitForTimeout(500);await shot(n);await geo(n,sel);await p.waitForTimeout(200);await shot(n+"_cuoi")});
 // khung sườn
 await go("/manager/dashboard");
 console.log(vp,"sidebar",await p.evaluate(()=>{const n=document.querySelector(".portal-nav");return JSON.stringify({ch:n.clientHeight,sh:n.scrollHeight,sw:getComputedStyle(n).scrollbarWidth,w:document.querySelector(".manager-sidebar").getBoundingClientRect().width})}));
 if(width<=1100){await step("drawer",async()=>{await p.locator(".portal-menu-button").click();await p.waitForTimeout(500);await shot("drawer");console.log(vp,"drawer",await p.evaluate(()=>{const a=document.querySelector(".manager-sidebar"),n=document.querySelector(".portal-nav");return JSON.stringify({aside:[a.clientHeight,a.scrollHeight],nav:[n.clientHeight,n.scrollHeight],focusTrong:a.contains(document.activeElement)})}));await p.keyboard.press("Escape");await p.waitForTimeout(300)})}
 else {await step("collapse",async()=>{await p.locator(".sidebar-toggle").click();await p.waitForTimeout(600);await shot("collapsed");console.log(vp,"collapsed",await p.evaluate(()=>{const n=document.querySelector(".portal-nav");return JSON.stringify({nav:[n.clientHeight,n.scrollHeight],w:document.querySelector(".manager-sidebar").getBoundingClientRect().width,main:document.querySelector(".manager-main-content").getBoundingClientRect().left})}));await p.locator(".sidebar-toggle").click();await p.waitForTimeout(400);
   await p.locator(".portal-nav").evaluate(n=>n.scrollTop=9999);await p.waitForTimeout(200);await shot("sidebar_cuon")})}
 await step("bell",async()=>{await p.locator(".manager-top-header .util-btn").nth(width<=1100?1:1).click();await p.waitForTimeout(700);await shot("bell");await p.keyboard.press("Escape");await p.mouse.click(5,height-150)});
 await go("/manager/dashboard");
 await dlg("help",".help-dialog",()=>p.locator('header button[aria-label="Trợ giúp"], header .util-btn').last().click()); await p.keyboard.press("Escape");
 await go("/manager/dashboard");
 await dlg("profile",".profile-drawer-panel",()=>p.locator("header .util-btn").nth(-2).click());
 await go("/manager/dashboard");
 await step("lang",async()=>{await p.locator(".manager-top-header .language-toggle, .manager-top-header [class*=lang]").first().click();await p.waitForTimeout(900);await shot("lang");await p.locator(".manager-top-header .language-toggle, .manager-top-header [class*=lang]").first().click();await p.waitForTimeout(400)});
 await step("charts",async()=>{await p.locator(".gender-chart-card").scrollIntoViewIfNeeded();await p.evaluate(()=>document.querySelector(".gender-chart-card").scrollIntoView());await p.waitForTimeout(2500);await shot("charts")});
 // tài khoản
 await go("/manager/account");console.log(vp,"account scrollY",await p.evaluate(()=>scrollY+" focus:"+document.activeElement.className));
 await dlg("account_add",'[role="dialog"]',()=>btn(/Thêm thành viên/).click());
 await go("/manager/account"); await dlg("account_edit",'[role="dialog"]',()=>btn(/^\s*Sửa/).click());
 await go("/manager/account"); await dlg("account_rel","main",()=>btn(/Liên kết quan hệ/).click());
 // rồi quay lại dashboard trong SPA: CSS manager.css đã nạp
 await step("spa_dash",async()=>{await p.evaluate(()=>{history.pushState({},"","/manager/dashboard");dispatchEvent(new PopStateEvent("popstate",{state:{}}))});await p.waitForTimeout(2000);await p.evaluate(()=>scrollTo(0,0));await shot("dashboard_sau_account");await p.evaluate(()=>document.querySelector(".manager-usage-card")?.scrollIntoView({block:"center"}));await p.waitForTimeout(300);await shot("dashboard_sau_account2")});
 await go("/manager/invitations"); await step("invite",async()=>{await btn(/Gửi lời mời/).click();await p.waitForTimeout(400);await shot("invite_rong")});
 await go("/manager/tasks"); await dlg("task_add",'[role="dialog"]',()=>btn(/Thêm sự kiện mới/).click());
 await go("/manager/tasks"); await dlg("task_ai",'[role="dialog"]',()=>btn(/Tạo Sự kiện/).click());
 await go("/manager/tasks"); await dlg("task_archive",'[role="dialog"]',()=>btn(/Lưu trữ/).click());
 await go("/manager/posts"); await dlg("post_add",'[role="dialog"]',()=>btn(/Câu chuyện/).click());
 await go("/manager/time-capsule"); await step("tc_reader",async()=>{await btn(/Người được chọn/).click();await p.waitForTimeout(400);await btn(/Người được chọn/).scrollIntoViewIfNeeded();await shot("tc_reader")});
 await go("/manager/fund");
 console.log(vp,"fund",await p.evaluate(()=>{const w=screen.width;return document.documentElement.scrollWidth+"/"+innerWidth+" "+[...document.querySelectorAll("main *")].filter(e=>e.getBoundingClientRect().right>w+1).slice(0,8).map(e=>e.tagName+"."+e.className+":"+Math.round(e.getBoundingClientRect().right)).join(" ; ")}));
 await shot("fund");
 for(const [n,re] of [["fund_pending",/Duyệt Giao Dịch/],["fund_expense",/Chi Tiền Mặt/],["fund_campaign",/Đợt Thu Mới/]]){await go("/manager/fund");await dlg(n,".modal-glass",()=>btn(re).click())}
 await go("/manager/calendar"); await dlg("cal_add",".vn-agenda-panel",()=>btn(/Thêm lịch/).click());
 for(const v of ["Ngày","Tuần"]){await go("/manager/calendar");await step("cal_"+v,async()=>{const l=p.locator(".vn-view-toggle button",{hasText:v});await l.evaluate(e=>e.scrollIntoView({block:"center"}));await l.click();await p.waitForTimeout(400);await shot(v==="Ngày"?"cal_day":"cal_week")})}
 await ctx.close();
}
await b.close();
