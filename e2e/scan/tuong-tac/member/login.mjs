import { chromium } from "@playwright/test"; import { accounts } from "../../../tests/helpers.mjs";
const br=await chromium.launch();const c=await br.newContext({locale:"vi-VN"});const p=await c.newPage();
p.on("response",async r=>{if(r.url().includes("login")&&r.request().method()==="POST")console.log(r.status(),r.status()>=400?await r.text():"")});
await p.goto("http://localhost:5180/login"); await p.fill('input[name=email]',accounts.member.email); await p.fill('input[name=password]',accounts.password); await p.click('button[type=submit]');
await p.waitForURL(/user\/dashboard/,{timeout:15000}).then(()=>c.storageState({path:process.argv[2]})).catch(async e=>{console.log("fail",p.url());await p.screenshot({path:"scan/out-tuong-tac/member/_login.png"})});await br.close();
