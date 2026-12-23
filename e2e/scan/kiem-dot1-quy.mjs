// Kiểm lại phần Quỹ của Đợt 1 (1.9–1.13) trên trình duyệt. Chạy: cd e2e && node scan/kiem-dot1-quy.mjs
// Chỉ mở hộp thoại rồi đóng, không gửi form.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { accounts } from "../tests/helpers.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, "out-tuong-tac", "dot1");
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const note = (id, ok, detail) => { results.push({ id, ok, detail }); process.stdout.write(`${ok ? "ĐẠT " : "HỎNG"} ${id} — ${detail}\n`); };
const check = async (id, fn) => { try { await fn(); } catch (error) { note(id, false, `lỗi script: ${String(error.message).split("\n")[0].slice(0, 200)}`); } };

const browser = await chromium.launch();
async function session(role) {
  const context = await browser.newContext({ baseURL: "http://localhost:5180", locale: "vi-VN", viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(accounts[role].email);
  await page.locator('input[name="password"]').fill(accounts.password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/dashboard/, { timeout: 30_000 });
  return { context, page };
}
const settle = async (page) => { await page.waitForLoadState("networkidle", { timeout: 12_000 }).catch(() => {}); await page.waitForTimeout(600); };
const pageWidth = (page) => page.evaluate(() => document.documentElement.scrollWidth);
const inView = (box, w, h) => Boolean(box) && box.x >= 0 && box.y >= 0 && box.x + box.width <= w + 1 && box.y + box.height <= h + 1;

// Mở một hộp thoại quỹ bằng nút mở, đo nút ×, bề rộng hộp, khả năng cuộn tới nút cuối; chụp ảnh rồi đóng bằng nút ×.
async function probeModal(page, id, opener, w, h, extra) {
  await check(id, async () => {
    await opener.first().click(); await page.waitForTimeout(500);
    const overlay = page.locator(".fund-modal-v2").last();
    const glass = overlay.locator(".modal-glass").first();
    const close = overlay.locator(".fund-modal-close").first();
    const closeBox = await close.boundingBox(); const glassBox = await glass.boundingBox();
    const hit = await close.evaluate((el) => { const r = el.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return top === el || el.contains(top); });
    await page.screenshot({ path: path.join(OUT, `${id.replace(/[^a-z0-9]+/gi, "_")}.png`) });
    const buttons = overlay.locator(".modal-glass button:not(.fund-modal-close)");
    const count = await buttons.count(); let lastOk = true; let lastText = "";
    if (count) { const last = buttons.nth(count - 1); await last.scrollIntoViewIfNeeded(); await page.waitForTimeout(200); lastOk = inView(await last.boundingBox(), w, h); lastText = (await last.innerText()).trim().slice(0, 20); }
    const more = extra ? await extra(overlay) : "";
    const ok = inView(closeBox, w, h) && hit && glassBox.x >= 0 && glassBox.x + glassBox.width <= w + 1 && glassBox.y >= 0 && glassBox.y + glassBox.height <= h + 1 && lastOk && !String(more).startsWith("HỎNG");
    note(id, ok, `nút × ${closeBox ? `${Math.round(closeBox.width)}x${Math.round(closeBox.height)} tại (${Math.round(closeBox.x)},${Math.round(closeBox.y)})` : "không có"}, bấm trúng: ${hit}; hộp x=${Math.round(glassBox.x)}..${Math.round(glassBox.x + glassBox.width)}, y=${Math.round(glassBox.y)}..${Math.round(glassBox.y + glassBox.height)} trên màn ${w}x${h}; nút cuối "${lastText}" ${lastOk ? "tới được" : "KHÔNG tới được"} ${more}`);
    await close.click(); await page.waitForTimeout(300);
    if (await page.locator(".fund-modal-v2").count()) throw new Error("bấm × không đóng hộp");
  });
}

const manager = await session("manager");
for (const [w, h] of [[1280, 800], [1024, 768], [390, 844]]) {
  const { page } = manager;
  await page.setViewportSize({ width: w, height: h }); await page.goto("/manager/fund"); await settle(page);
  await page.screenshot({ path: path.join(OUT, `${w}_manager_fund.png`), fullPage: true });
  note(`1.11 quỹ quản trị họ không tràn ngang (${w})`, (await pageWidth(page)) <= w + 1, `trang rộng ${await pageWidth(page)}px`);
  await probeModal(page, `1.9 hộp Giao dịch chờ duyệt (${w})`, page.locator("button.btn-premium.btn-outline"), w, h, async (overlay) => `; nút Đóng ở chân: ${await overlay.getByRole("button", { name: /^đóng$/i }).count()}`);
  await probeModal(page, `1.9 hộp Chi tiền mặt (${w})`, page.locator("button.btn-premium.btn-gold"), w, h);
  await probeModal(page, `1.13 hộp Đợt thu mới (${w})`, page.locator("button.btn-premium.btn-green"), w, h, async (overlay) => {
    const goals = await overlay.getByText(/mục tiêu cần thu/i).count();
    const covered = await overlay.evaluate((root) => {
      const footer = [...root.querySelectorAll("*")].find((el) => getComputedStyle(el).position === "sticky");
      return footer ? "còn phần tử sticky" : "không còn sticky";
    });
    return `${goals === 1 ? "" : "HỎNG "}; "Mục tiêu cần thu" xuất hiện ${goals} lần; ${covered}`;
  });
}
await manager.context.close();

const member = await session("member");
for (const [w, h] of [[1280, 800], [1366, 620], [390, 844], [360, 640]]) {
  const { page } = member;
  await page.setViewportSize({ width: w, height: h }); await page.goto("/user/fund"); await settle(page);
  await page.screenshot({ path: path.join(OUT, `${w}_member_fund.png`), fullPage: true });
  note(`1.10 quỹ thành viên không tràn ngang (${w})`, (await pageWidth(page)) <= w + 1, `trang rộng ${await pageWidth(page)}px`);
  await probeModal(page, `1.9 + 1.12 hộp Đóng góp tự nguyện (${w}x${h})`, page.locator("button.btn-premium.btn-gold"), w, h);
}
await member.context.close();
await browser.close();

const failed = results.filter((item) => !item.ok);
process.stdout.write(`\nTổng: ${results.length - failed.length}/${results.length} đạt\n`);
process.exit(failed.length ? 1 : 0);
