// Đăng nhập mỗi vai đúng 1 lần, lưu phiên ra thư mục tạm (đối số 1). Gặp 429 thì chờ theo Retry-After, không thử dồn.
import fs from "node:fs"; import { chromium } from "@playwright/test"; import { accounts } from "./lib.mjs";
const dir = process.argv[2]; const b = await chromium.launch();
for (const role of ["member", "manager", "admin"]) { const f = `${dir}/state-${role}.json`; if (fs.existsSync(f)) continue;
  for (let k = 0; k < 4; k++) { const c = await b.newContext({ baseURL: "http://localhost:5180", locale: "vi-VN" }); const p = await c.newPage(); await p.goto("/login"); await p.fill('input[name="email"]', accounts[role].email); await p.fill('input[name="password"]', accounts.password);
    const [r] = await Promise.all([p.waitForResponse((x) => /login/.test(x.url()) && x.request().method() === "POST"), p.click('button[type="submit"]')]);
    const ra = Number((await r.allHeaders())["retry-after"] || 0); console.log(role, r.status(), r.url(), "retry-after", ra);
    if (r.status() === 200) { await p.waitForURL((u) => !u.pathname.includes("login")); await p.waitForTimeout(1000); await c.storageState({ path: f }); await c.close(); break; }
    await c.close(); await new Promise((z) => setTimeout(z, ((ra || 120) + 3) * 1000)); } }
await b.close();
