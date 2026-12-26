import { chromium } from "@playwright/test"; import { accounts } from "../tests/helpers.mjs";
const browser = await chromium.launch();
const norm = (html) => html.replace(/:r[0-9a-z]+:/g, ":r:").replace(/\d{1,2}:\d{2}(:\d{2})?/g, "T").replace(/\s+/g, " ");
const [NEW, ...PATHS] = process.argv.slice(2);
async function snap(port, role, w, h, path) {
  const context = await browser.newContext({ baseURL: `http://localhost:${port}`, locale: "vi-VN", viewport: { width: w, height: h } });
  const page = await context.newPage(); const errors = []; page.on("pageerror", (e) => errors.push(String(e).slice(0, 160))); page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 160)); });
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(accounts[role].email); await page.locator('input[name="password"]').fill(accounts.password);
  await page.locator('button[type="submit"]').click(); await page.waitForURL(/dashboard|manager|user/, { timeout: 60000 });
  await page.goto(path); await page.waitForLoadState("networkidle").catch(() => {}); await page.waitForTimeout(3500);
  const body = page.locator(role === "manager" ? ".manager-view-body" : "main").first();
  const out = {}; out.initial = norm(await body.innerHTML());
  // bấm lần lượt tối đa 6 nút "an toàn" (không xóa/lưu/gửi) trong thân trang, chụp DOM toàn trang sau mỗi lần, Esc để đóng
  const labels = await body.locator("button").evaluateAll((els) => els.map((el, i) => ({ i, text: (el.innerText || el.getAttribute("aria-label") || el.title || "").trim().slice(0, 40), hidden: el.offsetParent === null, disabled: el.disabled })));
  const safe = labels.filter((b) => !b.hidden && !b.disabled && !/xóa|xoá|lưu|gửi|delete|save|duyệt|từ chối|khóa|đăng xuất|ai|micro|ghi âm/i.test(b.text)).slice(0, 6);
  out.buttons = JSON.stringify(labels.map((b) => b.text));
  for (const b of safe) {
    try { await body.locator("button").nth(b.i).click({ timeout: 4000 }); await page.waitForTimeout(900); out["sau:" + b.text + "#" + b.i] = norm(await page.locator("#root").innerHTML()); await page.keyboard.press("Escape"); await page.waitForTimeout(400); }
    catch (e) { out["sau:" + b.text + "#" + b.i] = "LỖI BẤM"; }
  }
  out.errors = JSON.stringify(errors); await context.close(); return out;
}
for (const spec of PATHS) { const [role, path] = spec.split("@");
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    const a = await snap(5204, role, w, h, path); const b = await snap(Number(NEW), role, w, h, path);
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const same = a[key] === b[key]; console.log(role, path, w, key.slice(0, 40), same ? "GIỐNG" : "KHÁC", (a[key] || "").length, (b[key] || "").length);
      if (!same && a[key] && b[key]) { let i = 0; while (i < a[key].length && a[key][i] === b[key][i]) i++; console.log("   gốc:", a[key].slice(Math.max(0, i - 100), i + 200)); console.log("   mới:", b[key].slice(Math.max(0, i - 100), i + 200)); }
    }
  }
}
await browser.close();
