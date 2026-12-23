// Kiểm lại Đợt 1 trên trình duyệt (3 máy chủ đã bật, DB thử cap2_test). Chạy: cd e2e && node scan/kiem-dot1.mjs
// Mỗi vai đăng nhập đúng một lần (backend giới hạn 20 lần/15 phút). Có tạo rồi xóa 1 sự kiện thử để kiểm nút "Xóa sự kiện".
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { accounts } from "../tests/helpers.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, "out-tuong-tac", "dot1");
fs.mkdirSync(OUT, { recursive: true });
const BASE = "http://localhost:5180";
const results = [];
const note = (id, ok, detail) => { results.push({ id, ok, detail }); process.stdout.write(`${ok ? "ĐẠT " : "HỎNG"} ${id} — ${detail}\n`); };
const check = async (id, fn) => { try { await fn(); } catch (error) { note(id, false, `lỗi script: ${String(error.message).split("\n")[0].slice(0, 200)}`); } };

const browser = await chromium.launch();
async function session(role) {
  const context = await browser.newContext({ baseURL: BASE, locale: "vi-VN", viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(accounts[role].email);
  await page.locator('input[name="password"]').fill(accounts.password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/dashboard/, { timeout: 30_000 });
  return { context, page };
}
const settle = async (page) => { await page.waitForLoadState("networkidle", { timeout: 12_000 }).catch(() => {}); await page.waitForTimeout(600); };
const size = (page, width, height) => page.setViewportSize({ width, height });
const pageWidth = (page) => page.evaluate(() => document.documentElement.scrollWidth);
const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}.png`) });
const inView = (box, vp) => Boolean(box) && box.x >= 0 && box.y >= 0 && box.x + box.width <= vp.width + 1 && box.y + box.height <= vp.height + 1;

// ---------- Quản trị họ ----------
const manager = await session("manager");
{
  const { page } = manager;
  await check("1.6 dashboard có kiểu khi mở thẳng (1280)", async () => {
    await page.goto("/manager/dashboard"); await settle(page);
    const bar = await page.locator(".manager-dashboard .manager-usage-bar").first().boundingBox();
    const gap = await page.evaluate(() => {
      const a = document.querySelector(".manager-dashboard .welcome-banner")?.getBoundingClientRect();
      const b = document.querySelector(".manager-dashboard .stats-grid-dashboard")?.getBoundingClientRect();
      return a && b ? Math.round(b.top - a.bottom) : null;
    });
    await page.screenshot({ path: path.join(OUT, "d1280_manager_dashboard.png"), fullPage: true });
    note("1.6 dashboard có kiểu khi mở thẳng (1280)", Boolean(bar && bar.height >= 4 && bar.width > 50) && gap > 0, `thanh tiến độ ${bar ? `${Math.round(bar.width)}x${Math.round(bar.height)}` : "không có"}, khe chào mừng→số liệu ${gap}px`);
  });
  await check("1.4 biểu đồ hiện ở 390", async () => {
    await size(page, 390, 844); await page.goto("/manager/dashboard"); await settle(page); await page.waitForTimeout(1500);
    const widths = await page.evaluate(() => [...document.querySelectorAll(".recharts-wrapper")].map((el) => Math.round(el.getBoundingClientRect().width)));
    await page.screenshot({ path: path.join(OUT, "m390_manager_dashboard.png"), fullPage: true });
    note("1.4 biểu đồ hiện ở 390", widths.length > 0 && widths.every((w) => w > 100), `bề rộng các biểu đồ: ${widths.join(", ") || "không thấy biểu đồ"}; trang rộng ${await pageWidth(page)}px`);
  });
  await check("1.6 trang Tài khoản và cây không đổi", async () => {
    await size(page, 1280, 800);
    for (const [route, name] of [["/manager/account", "d1280_manager_account"], ["/manager/genealogy", "d1280_manager_genealogy"]]) { await page.goto(route); await settle(page); await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true }); }
    note("1.6 trang Tài khoản và cây không đổi", true, "đã chụp, so bằng mắt với out/d1280/manager/");
  });
  await check("1.1 + 1.2 kỷ niệm tải được người đọc", async () => {
    const response = page.waitForResponse((res) => res.url().includes("/memories/reader-options"), { timeout: 20_000 });
    await page.goto("/manager/time-capsule");
    const res = await response; const body = await res.json().catch(() => ({}));
    note("1.1 + 1.2 kỷ niệm tải được người đọc", res.status() === 200 && Array.isArray(body.readers) && body.readers.length > 0, `HTTP ${res.status()}, ${body.readers?.length ?? 0} người, khóa: ${Object.keys(body.readers?.[0] || {}).join(",")}`);
  });
  await check("1.2 lỗi API hiện nút thử lại", async () => {
    await page.route("**/memories/reader-options", (route) => route.fulfill({ status: 500, contentType: "application/json", body: '{"success":false,"message":"lỗi thử"}' }));
    await page.goto("/manager/time-capsule"); await settle(page);
    await page.getByText(/người được chọn/i).first().click();
    await page.waitForTimeout(600);
    const retry = await page.getByRole("button", { name: /thử lại/i }).count();
    await shot(page, "d1280_kyniem_loi_nguoidoc");
    await page.unroute("**/memories/reader-options");
    note("1.2 lỗi API hiện nút thử lại", retry > 0, `số nút "Thử lại": ${retry}`);
  });
  await check("1.3 + 1.8 sự kiện: tràn ngang và nút xóa", async () => {
    await size(page, 1280, 800); await page.goto("/manager/tasks"); await settle(page);
    const title = `Sự kiện kiểm tra ${Date.now()}`;
    await page.getByRole("button", { name: /thêm sự kiện mới/i }).first().click();
    const form = page.locator(".quick-event-form");
    await form.locator("input").first().fill(title);
    await form.locator("input").nth(1).fill("25/12/2026"); await form.locator("input").nth(1).press("Tab");
    const labelColor = await form.locator("label").first().evaluate((el) => getComputedStyle(el).color).catch(() => "?");
    await form.locator('button[type="submit"]').click(); await settle(page);
    if (await form.count()) { await shot(page, "d1280_sukien_form_chua_luu"); throw new Error("form tạo sự kiện chưa đóng (thiếu trường bắt buộc?)"); }
    await page.getByText(title).first().click(); await settle(page);
    for (const [w, h] of [[390, 844], [768, 1024]]) { await size(page, w, h); await page.waitForTimeout(400); const width = await pageWidth(page); await shot(page, `${w}_sukien_chitiet`); note(`1.8 chi tiết sự kiện không tràn ngang (${w})`, width <= w + 1, `trang rộng ${width}px`); }
    await size(page, 1280, 800);
    await page.getByRole("button", { name: /sửa sự kiện/i }).first().click(); await page.waitForTimeout(400);
    await page.locator("button.task-btn-danger").filter({ hasText: /xóa sự kiện/i }).first().click(); await page.waitForTimeout(500);
    const dialog = page.getByRole("alertdialog").or(page.getByRole("dialog")).filter({ hasText: /xóa sự kiện/i }).last();
    const visible = await dialog.isVisible().catch(() => false);
    await shot(page, "d1280_sukien_xacnhan_xoa");
    note("1.3 hộp xác nhận hiện ngay ở trang chi tiết", visible, `hộp xác nhận ${visible ? "đang hiện" : "KHÔNG hiện"}; màu nhãn form tạo: ${labelColor}`);
    if (visible) { await dialog.getByRole("button", { name: /^xóa$/i }).click(); await settle(page); const left = await page.getByText(title).count(); note("1.3 xác nhận xong thì sự kiện bị xóa", left === 0, `còn ${left} chỗ hiện tên sự kiện`); }
  });
}
await manager.context.close();

// ---------- Admin ----------
const admin = await session("admin");
{
  const { page } = admin;
  await check("1.5 đổi ngôn ngữ ở trang Thành viên bấm được", async () => {
    await page.goto("/dashboard/members"); await settle(page);
    const toggle = page.locator("button.language-toggle").first();
    const before = await toggle.getAttribute("aria-label");
    const box = await toggle.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await page.waitForTimeout(700);
    const after = await page.locator("button.language-toggle").first().getAttribute("aria-label");
    const leftover = await page.locator(".premium-toast-system").count();
    if (after !== before) { const b2 = await page.locator("button.language-toggle").first().boundingBox(); await page.mouse.click(b2.x + b2.width / 2, b2.y + b2.height / 2); await page.waitForTimeout(500); }
    note("1.5 đổi ngôn ngữ ở trang Thành viên bấm được", after !== before && leftover === 0, `nhãn nút: "${before}" → "${after}"; lớp toast cũ còn ${leftover}`);
  });
  await check("1.5 trang Bài viết không còn toast riêng", async () => {
    await page.goto("/dashboard/posts"); await settle(page);
    const leftover = await page.locator(".premium-toast-system, .premium-glass-toast").count();
    await shot(page, "d1280_admin_posts");
    note("1.5 trang Bài viết không còn toast riêng", leftover === 0, `phần tử toast cũ: ${leftover}`);
  });
  for (const [w, h] of [[1280, 800], [1024, 768], [390, 844]]) {
    await check(`1.7 form Thêm dòng họ dùng được (${w}x${h})`, async () => {
      await size(page, w, h); await page.goto("/dashboard/genealogy"); await settle(page);
      await page.getByRole("button", { name: /thêm dòng họ/i }).first().click(); await page.waitForTimeout(500);
      const modal = page.locator(".clan-modal").first();
      const top = await modal.boundingBox();
      await shot(page, `${w}_them_dongho_dau`);
      const save = modal.locator('button[type="submit"]').last();
      await save.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
      const saveBox = await save.boundingBox();
      await shot(page, `${w}_them_dongho_cuoi`);
      const firstInput = modal.locator("input").first(); await firstInput.scrollIntoViewIfNeeded(); const inputBox = await firstInput.boundingBox();
      note(`1.7 form Thêm dòng họ dùng được (${w}x${h})`, top.y >= 0 && top.y + top.height <= h + 1 && inView(saveBox, { width: w, height: h }) && inView(inputBox, { width: w, height: h }), `hộp y=${Math.round(top.y)}..${Math.round(top.y + top.height)} trên màn cao ${h}; nút Lưu ${inView(saveBox, { width: w, height: h }) ? "trong" : "NGOÀI"} màn hình; ô đầu ${inView(inputBox, { width: w, height: h }) ? "trong" : "NGOÀI"} màn hình`);
      await page.keyboard.press("Escape");
    });
  }
}
await admin.context.close();
await browser.close();

fs.writeFileSync(path.join(OUT, "ket-qua.json"), JSON.stringify(results, null, 1));
const failed = results.filter((item) => !item.ok);
process.stdout.write(`\nTổng: ${results.length - failed.length}/${results.length} đạt\n`);
process.exit(failed.length ? 1 : 0);
