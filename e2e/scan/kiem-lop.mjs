// Kiểm lại lớp chồng, khung chat AI, chuông thông báo (mục 3.1-3.5, 3.8). Chạy: cd e2e && node scan/kiem-lop.mjs
import path from "node:path"; import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test"; import { accounts } from "../tests/helpers.mjs";
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "out-tuong-tac", "sau-lop");
const BASE = `http://localhost:${process.env.FE || 5180}`;
const browser = await chromium.launch();
async function session(role) {
  const context = await browser.newContext({ baseURL: BASE, locale: "vi-VN", viewport: { width: 1280, height: 800 } });
  const page = await context.newPage(); await page.goto("/login");
  await page.locator('input[name="email"]').fill(accounts[role].email); await page.locator('input[name="password"]').fill(accounts.password);
  await page.locator('button[type="submit"]').click(); await page.waitForURL(/dashboard/, { timeout: 30000 }); return page;
}
const settle = async (page) => { await page.waitForLoadState("networkidle", { timeout: 12000 }).catch(() => {}); await page.waitForTimeout(900); };
const rect = (page, sel) => page.evaluate((s) => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), h: Math.round(r.height), z: getComputedStyle(el).zIndex }; }, sel);
const HOME = { manager: "/manager/dashboard", member: "/user/dashboard" };
for (const role of ["manager", "member"]) {
  const page = await session(role);
  for (const [w, h] of [[390, 844], [360, 640], [844, 390], [1280, 800], [1366, 620]]) {
    await page.setViewportSize({ width: w, height: h }); await page.goto(HOME[role]); await settle(page);
    // Chuông
    await page.locator(".notification-bell-button").first().click(); await page.waitForTimeout(500);
    const panel = await rect(page, ".notification-panel"); const bell = await rect(page, ".notification-bell");
    await page.screenshot({ path: path.join(OUT, `${w}x${h}_${role}_chuong.png`) });
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    const closed = (await page.locator(".notification-panel").count()) === 0;
    // Chat
    await page.locator(".ai-chat-btn").first().click(); await page.waitForTimeout(700);
    const input = page.locator(".ai-chat-input textarea, .ai-chat-input input, textarea.ai-chat-input, input.ai-chat-input").first();
    if (await input.count()) { await input.fill("ông nội của tôi là ai"); await page.keyboard.press("Enter"); await page.waitForTimeout(6000); }
    const win = await rect(page, ".ai-chat-window"); const msgs = await rect(page, ".ai-chat-messages");
    await page.screenshot({ path: path.join(OUT, `${w}x${h}_${role}_chat.png`) });
    console.log(`${w}x${h}`, role, JSON.stringify({ panelInView: panel && panel.left >= 0 && panel.right <= w && panel.bottom <= h, panelBelowBell: panel && bell && panel.top >= bell.bottom - 2, escCloses: closed, chatTop: win?.top, chatBottom: win?.bottom, chatInView: win && win.top >= 0 && win.bottom <= h && win.left >= 0 && win.right <= w, msgsH: msgs?.h, z: win?.z }));
  }
  await page.context().close();
}
await browser.close();
