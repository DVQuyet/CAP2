// Đăng nhập MỘT lần, lưu phiên ra file ADMIN_STATE (ngoài repo) để khỏi chạm giới hạn đăng nhập theo IP.
import { chromium } from "@playwright/test"; import { accounts } from "../../../tests/helpers.mjs";
const b = await chromium.launch(); const c = await b.newContext({ baseURL: "http://localhost:5180", locale: "vi-VN" }); const p = await c.newPage();
await p.goto("/login"); await p.locator('input[name="email"]').fill(accounts.admin.email); await p.locator('input[name="password"]').fill(accounts.password);
const [r] = await Promise.all([p.waitForResponse((x) => /login/.test(x.url()) && x.request().method() === "POST"), p.locator('button[type="submit"]').click()]);
console.log(r.status(), r.headers()["retry-after"] || "");
if (r.ok()) { await p.waitForURL(/\/dashboard/); await c.storageState({ path: process.env.ADMIN_STATE }); console.log("ok"); } else process.exitCode = 1;
await b.close();
