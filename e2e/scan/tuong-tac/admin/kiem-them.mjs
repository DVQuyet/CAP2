import { chromium } from "@playwright/test"; import path from "node:path"; import { fileURLToPath } from "node:url";
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../out-tuong-tac/admin");
const b = await chromium.launch();
for (const [w, h] of [[1280, 800], [768, 1024], [390, 844]]) { const c = await b.newContext({ baseURL: "http://localhost:5180", storageState: process.env.ADMIN_STATE, viewport: { width: w, height: h }, locale: "vi-VN" }); const p = await c.newPage();
  await p.route(/\/api\//, (r) => (["GET", "OPTIONS"].includes(r.request().method()) ? r.fallback() : r.abort()));
  await p.goto("/dashboard/members"); await p.waitForTimeout(2500);
  const box = await p.locator(".language-toggle").boundingBox(); const l0 = await p.locator(".language-toggle").innerText();
  await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await p.waitForTimeout(500); console.log(w, "toggle", l0.replace(/\s/g, " "), "->", (await p.locator(".language-toggle").innerText()).replace(/\s/g, " "), await p.evaluate(([x, y]) => document.elementFromPoint(x, y).className, [box.x + 23, box.y + 23]));
  // Esc / focus trong các hộp thoại tự viết
  await p.locator(".clan-folder-card").nth(1).click(); await p.waitForTimeout(300); await p.locator(".premium-toolbar .admin-primary-btn").click(); await p.waitForTimeout(300);
  console.log("modal tk: role", await p.locator(".admin-account-modal").getAttribute("role"), "close label", await p.locator(".admin-account-modal .modal-close-btn").getAttribute("aria-label"), "focus", await p.evaluate(() => document.activeElement.className || document.activeElement.tagName));
  await p.keyboard.press("Escape"); await p.waitForTimeout(400); console.log("esc ->", await p.locator(".admin-account-modal").count());
  await p.goto("/dashboard/genealogy"); await p.waitForTimeout(2000); await p.locator(".add-clan-btn").click(); await p.waitForTimeout(400); console.log("modal clan role", await p.locator(".clan-modal").getAttribute("role"), await p.evaluate(() => { const bd = document.querySelector(".clan-modal-backdrop"); bd.scrollTop = 500; const r = document.querySelector(".clan-modal").getBoundingClientRect(); return ["scrollTop", bd.scrollTop, r.top, r.bottom, innerHeight, "body overflow", getComputedStyle(document.body).overflow]; }));
  await p.mouse.move(w / 2, h / 2); await p.mouse.wheel(0, 600); await p.waitForTimeout(400); console.log("wheel -> modal top", await p.evaluate(() => [document.querySelector(".clan-modal").getBoundingClientRect().top, scrollY])); await p.screenshot({ path: `${OUT}/x_clan_${w}.png` }); await c.close(); }
await b.close();
