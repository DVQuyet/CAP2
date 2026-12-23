import { chromium } from "@playwright/test"; import fs from "node:fs";
const acc=JSON.parse(fs.readFileSync(new URL("../../../accounts.json",import.meta.url)));
const OUT=new URL("../../out-tuong-tac/manager/",import.meta.url).pathname.replace(/^\/(\w:)/,"$1");
const b=await chromium.launch(); let state;
for(const [vp,w,h,mob] of [["m390",390,844,true],["d1280",1280,800,false],["m390nt",390,844,false],["d1366",1366,768,false]]){
 const ctx=await b.newContext({viewport:{width:w,height:h},baseURL:"http://localhost:5180",locale:"vi-VN",isMobile:mob,hasTouch:mob,storageState:state});
 const p=await ctx.newPage();p.setDefaultTimeout(6000);
 if(!state){await p.goto("/login");await p.fill('input[name="email"]',acc.manager.email);await p.fill('input[name="password"]',acc.password);await p.click('button[type="submit"]');try{await p.waitForURL(/manager\/dashboard/,{timeout:30000})}catch{console.log("LOGIN LỖI",await p.locator("form").innerText());process.exit(1)};state=await ctx.storageState()}
 await ctx.route("**/api/**",r=>r.request().method()==="GET"?r.continue():r.abort());
 const go=async u=>{await p.goto(u);await p.waitForLoadState("networkidle").catch(()=>{});await p.waitForTimeout(900)};
 await go("/manager/dashboard");
 const ch=()=>p.evaluate(()=>[...document.querySelectorAll(".recharts-responsive-container")].map(c=>{const s=c.querySelector("svg.recharts-surface"),r=c.getBoundingClientRect(),q=s?.getBoundingClientRect();return `box ${Math.round(r.width)}x${Math.round(r.height)} svg ${q?Math.round(q.width)+"x"+Math.round(q.height):"-"} sector ${c.querySelectorAll(".recharts-sector").length} bar ${c.querySelectorAll(".recharts-bar-rectangle path").length} axis ${c.querySelectorAll(".recharts-cartesian-axis").length}`}).join(" | "));
 console.log(vp,"chart",await ch());await p.evaluate(()=>document.querySelector(".gender-chart-card").scrollIntoView({behavior:"instant"}));await p.waitForTimeout(5000);console.log(vp,"chart sau 5s",await ch());await p.screenshot({path:`${OUT}${vp}_charts5s.png`});
 for(const u of ["dashboard","account","invitations","calendar","fund","time-capsule","billing"]){await go("/manager/"+u);console.log(vp,u,await p.evaluate(()=>{const n=document.querySelector(".portal-nav"),q=n.getBoundingClientRect();return JSON.stringify({sidebar:Math.round(document.querySelector(".manager-sidebar").getBoundingClientRect().width),nav:n.clientHeight+"/"+n.scrollHeight,an:[...n.querySelectorAll("a")].filter(a=>a.getBoundingClientRect().bottom>q.bottom+2).map(a=>a.innerText.split("\n").pop()),thayMuc:(()=>{const a=n.querySelector(".is-active")?.getBoundingClientRect();return a?a.bottom<=q.bottom+2:null})()})}))}
 await go("/manager/fund");
 for(const re of [/Chi Tiền Mặt/,/Đợt Thu Mới/,/Duyệt Giao Dịch/]){await p.locator("main button:visible",{hasText:re}).first().click();await p.waitForTimeout(500);
  console.log(vp,re+"",await p.evaluate(()=>{const m=document.querySelector(".modal-glass"),x=m.querySelector(".close-btn"),s=getComputedStyle(x),r=x.getBoundingClientRect(),t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2),R=e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(Math.round).join()};return JSON.stringify({modal:R(m),x:R(x),pos:s.position,color:s.color,bg:s.backgroundColor,op:s.opacity,trungX:t?.className,rong:screen.width,foot:m.querySelector(".modal-footer")&&R(m.querySelector(".modal-footer"))})}));
  await p.keyboard.press("Escape");await p.waitForTimeout(300);console.log("   Esc đóng:",!(await p.locator(".modal-glass").count()));
  await go("/manager/fund")}
 for(const [u,sels] of [["invitations",[".invite-management-header h2",".invite-management-header p"]],["duplicates",[".dup-head h1",".dup-head p",".dup-head a",".state-title"]],["posts",[".state-box"]],["fund",[".fund-analytics-compact div"]],["tasks",["main h2","main h1"]]]){await go("/manager/"+u);console.log(vp,u,JSON.stringify(await p.evaluate(s=>s.map(q=>{const e=[...document.querySelectorAll(q)].pop();return e?q+" "+getComputedStyle(e).color+" "+getComputedStyle(e).fontFamily.slice(0,40):q+" -"}),sels)))}
 await go("/manager/calendar");console.log(vp,"cal toolbar",await p.evaluate(()=>{const a=document.querySelector(".vn-view-toggle").getBoundingClientRect(),b=document.querySelector(".vn-calendar-shell").getBoundingClientRect();return `toggle phải ${Math.round(a.right)} khung phải ${Math.round(b.right)}`}));
 await ctx.close();}
await b.close();
