// Chụp khung sườn ba cổng sau khi gộp: sidebar, thanh trên, ngăn kéo, nút AI. Chạy: cd e2e && node scan/kiem-khung.mjs
import path from "node:path"; import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test"; import { accounts } from "../tests/helpers.mjs";
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "out-tuong-tac", "sau-gop");
const BASE = `http://localhost:${process.env.FE || 5180}`;
const HOME = { admin: "/dashboard", manager: "/manager/dashboard", member: "/user/dashboard" };
const browser = await chromium.launch();
for (const role of ["admin", "manager", "member"]) {
  const context = await browser.newContext({ baseURL: BASE, locale: "vi-VN", viewport: { width: 1280, height: 800 } });
  const page = await context.newPage(); const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/login"); await page.locator('input[name="email"]').fill(accounts[role].email); await page.locator('input[name="password"]').fill(accounts.password);
  await page.locator('button[type="submit"]').click(); await page.waitForURL(/dashboard/, { timeout: 30000 });
  for (const [w, h] of [[1280, 800], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h }); await page.goto(HOME[role]); await page.waitForLoadState("networkidle").catch(() => {}); await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(OUT, `${role}-${w}.png`) });
    if (w === 390) {
      await page.locator(".portal-menu-button").first().click(); await page.waitForTimeout(600);
      await page.screenshot({ path: path.join(OUT, `${role}-${w}-mo.png`) });
      const z = await page.evaluate(() => { const zi = (s) => { const el = document.querySelector(s); return el ? getComputedStyle(el).zIndex : null; }; const at = document.elementFromPoint(window.innerWidth - 40, window.innerHeight - 40); return { aiBtn: zi(".ai-chat-btn"), topAtAiCorner: at?.className?.toString().slice(0, 60) }; });
      console.log(role, w, JSON.stringify(z)); await page.keyboard.press("Escape");
    }
  }
  console.log(role, "pageErrors", errors.length); await context.close();
}
await browser.close();
