// Kiểm lại bảng thành thẻ, tương phản, form tài khoản (mục 4.2, 4.7, 4.8, 4.10). Chạy: cd e2e && node scan/kiem-trang.mjs
import path from "node:path"; import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test"; import { accounts } from "../tests/helpers.mjs";
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "out-tuong-tac", "sau-trang");
const BASE = `http://localhost:${process.env.FE || 5180}`;
const browser = await chromium.launch();
async function session(role) {
  const context = await browser.newContext({ baseURL: BASE, locale: "vi-VN", viewport: { width: 1280, height: 800 } });
  const page = await context.newPage(); await page.goto("/login");
  await page.locator('input[name="email"]').fill(accounts[role].email); await page.locator('input[name="password"]').fill(accounts.password);
  await page.locator('button[type="submit"]').click(); await page.waitForURL(/dashboard/, { timeout: 30000 }); return page;
}
const settle = async (page) => { await page.waitForLoadState("networkidle", { timeout: 12000 }).catch(() => {}); await page.waitForTimeout(900); };
const slug = (r) => r.replace(/^\//, "").replace(/[^a-z0-9]+/gi, "_");
const PAGES = { manager: ["/manager/account", "/manager/invitations", "/manager/duplicates", "/manager/tasks", "/manager/posts", "/manager/billing", "/manager/fund"], admin: ["/dashboard/members", "/dashboard/posts", "/dashboard/billing", "/dashboard/invitations", "/dashboard/tasks"], member: ["/user/tasks", "/user/fund"] };
for (const [role, routes] of Object.entries(PAGES)) {
  const page = await session(role);
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const route of routes) {
      await page.goto(route); await settle(page);
      const info = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - window.innerWidth, tables: document.querySelectorAll("table").length, cards: document.querySelectorAll(".ui-table-cards").length }));
      await page.screenshot({ path: path.join(OUT, `${w}_${role}_${slug(route)}.png`), fullPage: true });
      console.log(w, role, route, JSON.stringify(info));
    }
  }
  if (role === "manager") {
    for (const [w, h] of [[390, 844], [1280, 800]]) {
      await page.setViewportSize({ width: w, height: h }); await page.goto("/manager/account"); await settle(page);
      const btn = page.getByRole("button", { name: /Thêm|Tạo/ }).first();
      if (await btn.count()) { await btn.click(); await page.waitForTimeout(600); await page.screenshot({ path: path.join(OUT, `${w}_manager_account_tao.png`) });
        const d = await page.evaluate(() => { const dlg = document.querySelector('[role="dialog"]'); if (!dlg) return null; const inputs = [...dlg.querySelectorAll("input, select, textarea")].filter((el) => el.type !== "hidden"); return { inputs: inputs.length, unlabeled: inputs.filter((el) => !(el.labels?.length || el.getAttribute("aria-label") || el.getAttribute("aria-labelledby"))).length }; });
        console.log(w, "dialog tạo tài khoản", JSON.stringify(d)); await page.keyboard.press("Escape"); }
    }
  }
  await page.context().close();
}
await browser.close();
