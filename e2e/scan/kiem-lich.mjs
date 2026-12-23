// Kiểm lại lịch, kỷ niệm, dashboard sau khi sửa (mục 4.1, 4.9, 4.12). Chạy: cd e2e && FE=5184 node scan/kiem-lich.mjs
import path from "node:path"; import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test"; import { accounts } from "../tests/helpers.mjs";
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "out-tuong-tac", "sau-lich");
const BASE = `http://localhost:${process.env.FE || 5180}`;
const browser = await chromium.launch();
async function session(role) {
  const context = await browser.newContext({ baseURL: BASE, locale: "vi-VN", viewport: { width: 1280, height: 800 } });
  const page = await context.newPage(); await page.goto("/login");
  await page.locator('input[name="email"]').fill(accounts[role].email); await page.locator('input[name="password"]').fill(accounts.password);
  await page.locator('button[type="submit"]').click(); await page.waitForURL(/dashboard/, { timeout: 30000 }); return page;
}
const settle = async (page) => { await page.waitForLoadState("networkidle", { timeout: 12000 }).catch(() => {}); await page.waitForTimeout(900); };
const page = await session("manager");
for (const [w, h] of [[390, 844], [360, 640], [768, 1024], [1280, 800]]) {
  await page.setViewportSize({ width: w, height: h }); await page.goto("/manager/calendar"); await settle(page);
  await page.screenshot({ path: path.join(OUT, `${w}_lich.png`), fullPage: w < 700 });
  const info = await page.evaluate(() => {
    const today = document.querySelector(".vn-day-cell.is-today"); const tb = document.querySelector(".vn-calendar-toolbar, .vn-toolbar");
    const card = tb?.closest("section, article, div[class*=card], .vn-calendar-card") || tb?.parentElement;
    const rects = [...(tb?.querySelectorAll("button, h2, h3, select") || [])].map((el) => el.getBoundingClientRect());
    const cr = card?.getBoundingClientRect();
    const grid = document.querySelector(".vn-day-cell")?.getBoundingClientRect();
    return { pageW: document.documentElement.scrollWidth, todayAfter: today ? getComputedStyle(today, "::after").content : null, todayAfterPos: today ? getComputedStyle(today, "::after").position : null,
      overflowRight: cr ? Math.round(Math.max(...rects.map((r) => r.right)) - cr.right) : null, gridTop: grid ? Math.round(grid.top) : null };
  });
  console.log(w, JSON.stringify(info));
}
await page.setViewportSize({ width: 1280, height: 800 });
for (const view of ["Tuần", "Ngày"]) { await page.getByRole("button", { name: new RegExp(`^${view}$`) }).first().click().catch(() => {}); await page.waitForTimeout(500); await page.screenshot({ path: path.join(OUT, `1280_lich_${view}.png`) }); }
await page.locator("button.language-toggle").first().click(); await page.waitForTimeout(700); await page.screenshot({ path: path.join(OUT, "1280_lich_en.png") });
await page.locator("button.language-toggle").first().click(); await page.waitForTimeout(500);
for (const [w, h] of [[390, 844], [768, 1024]]) { await page.setViewportSize({ width: w, height: h }); await page.goto("/manager/time-capsule"); await settle(page); await page.screenshot({ path: path.join(OUT, `${w}_kyniem.png`) }); }
for (const [w, h] of [[768, 1024], [1024, 768], [1280, 800]]) { await page.setViewportSize({ width: w, height: h }); await page.goto("/manager/dashboard"); await settle(page); await page.waitForTimeout(1200); await page.screenshot({ path: path.join(OUT, `${w}_dashboard.png`), fullPage: true }); }
await browser.close();
