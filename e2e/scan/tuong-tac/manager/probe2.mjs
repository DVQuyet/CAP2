import { chromium } from "@playwright/test"; import fs from "node:fs";
const acc=JSON.parse(fs.readFileSync(new URL("../../../accounts.json",import.meta.url)));
const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:390,height:844},baseURL:"http://localhost:5180",locale:"vi-VN"});const p=await ctx.newPage();
await p.goto("/login");await p.fill('input[name="email"]',acc.manager.email);await p.fill('input[name="password"]',acc.password);await p.click('button[type="submit"]');await p.waitForURL(/manager\/dashboard/,{timeout:30000});
for(const w of [390,430,520,600,640,641,700,768]){await p.setViewportSize({width:w,height:844});await p.goto("/manager/dashboard");await p.waitForLoadState("networkidle").catch(()=>{});await p.waitForTimeout(2000);
console.log(w,await p.evaluate(()=>[...document.querySelectorAll(".recharts-wrapper > svg, .recharts-wrapper svg.recharts-surface[role=application]")].map(s=>{const c=getComputedStyle(s);return `attr ${s.getAttribute("width")} style "${s.getAttribute("style")}" css w ${c.width} max ${c.maxWidth} cha ${getComputedStyle(s.parentElement).width}/${getComputedStyle(s.parentElement).display}`}).join(" || ")))}
await p.setViewportSize({width:1280,height:800});await p.goto("/manager/posts");await p.waitForTimeout(1500);
console.log(await p.evaluate(()=>[...document.querySelectorAll("main button .material-symbols-outlined")].map(e=>e.textContent+" "+getComputedStyle(e).color).join(" | ")));
await p.goto("/manager/tasks");await p.waitForTimeout(1500);console.log(await p.evaluate(()=>[...document.querySelectorAll("main .manager-view-body button .material-symbols-outlined")].map(e=>e.textContent+" "+getComputedStyle(e).color).join(" | ")));
await p.goto("/manager/invitations");await p.waitForTimeout(1500);console.log(await p.evaluate(()=>[...document.querySelectorAll(".invite-management-header .material-symbols-outlined")].map(e=>e.textContent+" "+getComputedStyle(e).color+" btn "+getComputedStyle(e.parentElement).backgroundColor).join(" | ")));
await b.close();
