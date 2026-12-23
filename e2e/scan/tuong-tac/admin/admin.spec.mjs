// Soi trạng thái tương tác vai admin. Chặn mọi lệnh ghi (trừ đăng nhập); dữ liệu dài/nhiều là giả ở tầng trình duyệt (page.route), không đụng DB.
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import { test } from "@playwright/test";
import { detectLayoutIssues } from "../../detect.js";
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../out-tuong-tac/admin");
const VPS = { m390: [390, 844], t768: [768, 1024], d1280: [1280, 800], l1024: [1024, 768] };
const now = "2026-12-20T03:00:00.000Z";
const posts = Array.from({ length: 23 }, (_, i) => ({ id: 9000 + i, author_name: "Trần Văn Quản", content: "Kính mời bà con trong họ về dự lễ giỗ tổ và họp mặt đầu xuân tại nhà thờ họ, thời gian từ sáng sớm. ".repeat(2), created_at: now, status: ["approved", "pending", "rejected"][i % 3] }));
const events = Array.from({ length: 4 }, (_, i) => ({ id: 700 + i, title: "Lễ giỗ tổ họ Trần lần thứ " + (i + 1), description: "Chuẩn bị mâm cỗ, mời khách, dọn dẹp nhà thờ họ và đón tiếp bà con ở xa về dự.", start_date: "2027-01-10", end_date: "2027-01-12", status: i === 1 ? "ongoing" : "upcoming", clan_id: 90001, assignment_count: 3, completed_assignment_count: 1 }));
const invites = Array.from({ length: 4 }, (_, i) => ({ id: i + 1, email: `nguoi.duoc.moi.ten.dai.${i}@example.com`, generation: 3, role: i ? "member" : "manager", status: ["pending", "accepted", "expired", "pending"][i], expires_at: now, created_at: now }));
const sec = (id, key, extra = {}) => ({ id, section_key: key, sort_order: id, is_visible: true, items_custom: true, updated_at: now, title_vi: "Kết nối cội nguồn", title_en: "Connecting roots", body_vi: "Mô tả dài của mục này. ".repeat(6), body_en: "Long description. ".repeat(6), tag_vi: "Giới thiệu", tag_en: "About", image_url: "", items: [1, 2, 3].map((n) => ({ id: id * 10 + n, is_visible: n !== 2, icon: "bolt", title_vi: `Mục con số ${n} có tên khá dài để thử xuống dòng`, title_en: `Item ${n}`, body_vi: "Nội dung", body_en: "Body", link_label_vi: `Nút ${n}`, link_label_en: `Btn ${n}`, link_url: "/clan-register" })), ...extra });
for (const [vp, [width, height]] of Object.entries(VPS)) test(`admin ${vp}`, async ({ browser }) => {
  test.setTimeout(12 * 60_000);
  const mobile = /^[mt]/.test(vp); const dir = path.join(OUT, vp); fs.mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ storageState: process.env.ADMIN_STATE, viewport: { width, height }, locale: "vi-VN", hasTouch: mobile, isMobile: mobile });
  const page = await ctx.newPage(); const log = []; const blocked = []; const res = [];
  page.on("console", (m) => m.type() === "error" && log.push(m.text().slice(0, 250))); page.on("pageerror", (e) => log.push("PAGEERROR " + e.message.slice(0, 250)));
  page.setDefaultTimeout(6000); await page.goto("/dashboard", { timeout: 30000 }); await page.waitForURL(/\/dashboard/);
  await page.route(/\/api\//, (r) => { const q = r.request(); if (["GET", "OPTIONS", "HEAD"].includes(q.method())) return r.fallback(); blocked.push(q.method() + " " + q.url()); return r.abort(); });
  let step = 0;
  const shot = async (name, fn) => { try { if (fn) await fn(); await page.waitForTimeout(500); const d = await page.evaluate(detectLayoutIssues); await page.screenshot({ path: path.join(dir, `${name}.png`) }); res.push({ name, overflowX: d.overflowX, covered: d.covered.slice(0, 8), offscreen: d.offscreen.slice(0, 5), overlap: d.fixedOverlap.slice(0, 5) }); } catch (e) { res.push({ name, err: e.message.slice(0, 300) }); } step++; };
  const go = async (u) => { await page.goto(u); await page.waitForLoadState("networkidle", { timeout: 9000 }).catch(() => {}); await page.waitForTimeout(500); };
  const m = async (name, sel) => { const v = await page.evaluate((s) => [...document.querySelectorAll(s)].slice(0, 6).map((e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return { s, t: (e.innerText || "").slice(0, 40), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), sw: e.scrollWidth, sh: e.scrollHeight, ch: e.clientHeight, cw: e.clientWidth, oy: c.overflowY, color: c.color, z: c.zIndex, pe: c.pointerEvents }; }), sel); res.push({ measure: name, v }); };
  const esc = () => page.keyboard.press("Escape");
  const B = (n, o = {}) => page.getByRole("button", { name: n, ...o }).first();
  // Khung sườn
  await go("/dashboard"); await page.waitForTimeout(2000); await shot("01_tongquan");
  await m("donut", ".donut-chart-layout, .plan-legend-item, .chart-card");
  if (width <= 1100) { await shot("02_ngankeo", () => page.locator(".portal-menu-button").click()); await m("ngankeo", ".admin-sidebar, .portal-nav, .admin-sidebar .sidebar-brand, .logout-btn");
    await shot("02b_ngankeo_cuoi", () => page.evaluate(() => { const s = document.querySelector(".admin-sidebar"); s.scrollTop = 9999; document.querySelector(".portal-nav").scrollTop = 9999; }));
    await shot("02c_ngankeo_esc", esc); }
  else { for (const u of ["/dashboard", "/dashboard/genealogy", "/dashboard/posts", "/dashboard/landing", "/dashboard/billing", "/dashboard/calendar"]) { await go(u); await m("sidebar " + u, ".admin-sidebar, .portal-nav"); }
    await shot("02_thugon", () => page.locator(".sidebar-toggle").click()); res.push({ a11y: await page.locator(".logout-btn").evaluate((e) => e.outerHTML) }); }
  await go("/dashboard"); await shot("03_en", () => page.locator(".language-toggle").click()); await go("/dashboard/invitations"); await shot("03b_en_invite"); await go("/dashboard/calendar"); await shot("03c_en_calendar"); await page.locator(".language-toggle").click();
  // Dòng họ
  await go("/dashboard/genealogy"); await m("dongho", ".genealogy-management, .clan-sidebar, .tree-view-main, .clan-item, .clan-actions button, .clan-list, .clan-search-box");
  await shot("10_them_dongho", () => page.locator(".add-clan-btn").click()); await m("modal clan", ".clan-modal, .clan-modal-backdrop, .close-modal, .clan-modal-actions button");
  await shot("10b_form_loi", async () => { await page.locator(".clan-modal-actions button[type=submit]").click({ timeout: 3000 }); });
  await page.evaluate(() => document.querySelector(".close-modal")?.click()); await page.waitForTimeout(300);
  await shot("11_sua_dongho", () => page.locator(".clan-actions button").first().click({ timeout: 4000 })); await page.evaluate(() => document.querySelector(".close-modal")?.click());
  await shot("12_xoa_dongho", () => page.locator(".clan-actions button.danger").first().click({ timeout: 4000 })); await esc(); await page.waitForTimeout(300); res.push({ dialogSauEsc: await page.locator('[role="alertdialog"]').count() });
  await shot("13_tim_rong", () => page.locator(".clan-search-box input").fill("zzzz"));
  // focus bàn phím + nhiều dòng họ
  const clansBody = await page.evaluate(async () => { const t = localStorage.getItem("auth_token") || localStorage.getItem("token"); const u = performance.getEntriesByType("resource").map((r) => r.name).find((n) => n.includes("/api/admin/clans?")); return (await fetch(u, { headers: { Authorization: "Bearer " + t } })).json(); });
  await page.route(/\/api\/admin\/clans\?/, (r) => { const c = clansBody.clans[0]; r.fulfill({ json: { ...clansBody, clans: [c, ...Array.from({ length: 27 }, (_, i) => ({ ...c, id: 95000 + i, clan_name: `Dòng họ Nguyễn Phước Tộc chi nhánh thứ ${i + 1}` }))] } }); });
  await go("/dashboard/genealogy"); await shot("14_nhieu_dongho"); await m("nhieu", ".genealogy-management, .clan-sidebar, .clan-list, .clan-item");
  res.push({ opacityChuaChon: await page.locator(".clan-actions").nth(1).evaluate((e) => getComputedStyle(e).opacity) });
  await page.locator(".clan-item").nth(1).focus(); await page.keyboard.press("Tab"); await shot("14b_focus_nut_an"); res.push({ focus: await page.evaluate(() => { const e = document.activeElement; return [e.getAttribute("aria-label"), getComputedStyle(e.parentElement).opacity]; }) });
  // Bài viết
  await go("/dashboard/posts"); await shot("20_baiviet_nhieu"); await m("h1", ".page-header h1");
  await page.route(/\/api\/admin\/posts\/clan\//, (r) => r.fulfill({ json: { posts } }));
  await go("/dashboard/posts/clan/90001"); await shot("21_bang_baiviet"); await m("bang bai", ".posts-list-container, .premium-table, .action-buttons, .action-buttons button, .breadcrumb-nav");
  await shot("21b_bang_phai", () => page.evaluate(() => { document.querySelector(".posts-list-container").scrollLeft = 9999; }));
  await shot("21c_phantrang", () => page.locator(".table-pagination").scrollIntoViewIfNeeded());
  await shot("22_xoa_bai", () => page.locator(".icon-btn-delete").first().click({ timeout: 4000 })); await m("nut xoa", ".modal-buttons button, .premium-confirm-modal"); await esc(); await page.waitForTimeout(300); res.push({ xoaBaiSauEsc: await page.locator(".premium-confirm-modal").count() }); await page.locator(".modal-btn-cancel").click({ timeout: 1500 }).catch(() => {});
  // toast lỗi (lệnh ghi bị chặn ở trình duyệt nên chỉ ra toast lỗi)
  await page.evaluate(() => window.scrollTo(0, 0)); await shot("23_toast", () => page.locator(".icon-btn-check").first().click({ timeout: 4000 })); await m("toast", ".premium-glass-toast");
  // Tài khoản
  await go("/dashboard/members"); await m("toast members", ".premium-toast-system, .premium-toast"); await m("lang", ".language-toggle");
  await shot("30_taikhoan"); if (!mobile) { let ok = true; try { await page.locator(".language-toggle").click({ timeout: 2500 }); } catch (e) { ok = e.message.slice(0, 600); } res.push({ bamDoiNgonNgu: ok, lang: await page.evaluate(() => document.documentElement.lang) }); if (ok === true) await page.locator(".language-toggle").click(); }
  await shot("30b_tim_rong", () => page.locator(".search-box-premium input").fill("zzz")); await page.locator(".search-box-premium input").fill("");
  await shot("31_bang_taikhoan", () => page.locator(".clan-folder-card").nth(1).click()); await m("bang tk", ".premium-dark-glass, .premium-table, .action-buttons-grid, .action-btn-circle, .premium-toolbar, .admin-primary-btn, .search-box-premium");
  await shot("31b_phai", () => page.evaluate(() => { const g = document.querySelector(".premium-dark-glass"); g.scrollLeft = 9999; window.scrollTo(9999, 200); })); await page.evaluate(() => window.scrollTo(0, 0));
  await shot("32_them_tk", () => page.locator(".premium-toolbar .admin-primary-btn").click()); await m("modal tk", ".admin-account-modal, .admin-modal-backdrop"); await shot("32b_cuoi", () => page.evaluate(() => { document.querySelector(".admin-account-modal").scrollTop = 9999; })); await page.locator(".admin-secondary-btn").click().catch(() => {});
  await shot("33_sua_tk", () => page.locator(".action-btn-circle[aria-label]").nth(1).click({ timeout: 4000 })); await page.locator(".admin-secondary-btn").click({ timeout: 2000 }).catch(() => {});
  await shot("34_xoa_tk", () => page.locator(".action-btn-circle.delete").first().click({ timeout: 4000 })); await page.locator(".btn-premium-cancel").click({ timeout: 2000 }).catch(() => {});
  // Lời mời
  await go("/dashboard/invitations"); await m("loimoi", ".invite-management-header h2, .invite-management-header p, .invite-management-header button, .invite-management-header button span"); await shot("40_loi_form", () => page.locator(".invite-form button[type=submit]").click()); await m("alert", ".invite-alert");
  await page.route(/\/api\/invitations(\?|$)/, (r) => r.request().method() === "GET" ? r.fulfill({ json: { invitations: invites } }) : r.abort()); await go("/dashboard/invitations"); await shot("41_bang_loimoi", () => page.locator(".invite-table").scrollIntoViewIfNeeded()); await shot("41b", () => page.evaluate(() => window.scrollTo(0, 9999)));
  // Gói
  await go("/dashboard/billing"); await shot("50_them_goi", async () => { await B("Thêm gói").click(); await page.locator(".billing-plan-form").scrollIntoViewIfNeeded(); }); await shot("50b", () => page.evaluate(() => document.querySelector(".billing-plan-form .billing-actions-row").scrollIntoView({ block: "center" }))); await B("Hủy").click().catch(() => {});
  await page.evaluate(() => window.scrollTo(0, 9999)); await shot("51_sua_goi", () => B("Sửa gói").click()); res.push({ suaGoiFormTrongKhung: await page.evaluate(() => { const r = document.querySelector(".billing-plan-form")?.getBoundingClientRect(); return r && [r.top, r.bottom, innerHeight]; }) }); await m("goi h2", ".billing-section-title h2");
  // Lịch
  await go("/dashboard/calendar"); await m("lich", ".vn-calendar-toolbar, .vn-toolbar-left, .vn-toolbar-left button, .vn-today-btn"); await shot("60_tuan", () => B("Tuần").click()); await shot("61_ngay", () => B("Ngày", { exact: true }).click());
  await shot("62_them_lich", async () => { await B("Thêm lịch").click(); await B("Thêm lịch").scrollIntoViewIfNeeded().catch(() => {}); }); await shot("62b", () => page.evaluate(() => window.scrollTo(0, 9999)));
  // Trang giới thiệu (nội dung giả)
  await page.route(/\/api\/admin\/landing/, (r) => r.request().method() === "GET" ? r.fulfill({ json: { sections: ["hero", "about", "features", "demo", "stats", "news", "guide", "faq"].map((k, i) => sec(i + 1, k)) } }) : r.abort());
  await go("/dashboard/landing"); await shot("70_landing"); await m("landing", ".landing-status, .landing-group-tabs, .landing-section-tabs, .landing-panel");
  await page.screenshot({ path: path.join(dir, "70_landing_full.png"), fullPage: true });
  await shot("71_sua_muc", () => page.locator(".landing-item .landing-btn[aria-expanded]").first().click()); await shot("71b_sua_muc", () => page.locator(".landing-item-form").first().scrollIntoViewIfNeeded());
  await shot("72_xoa_muc", () => page.locator(".landing-item .is-danger").first().click()); await esc(); await page.waitForTimeout(300);
  // lỗi lưu: thông báo trạng thái ở đầu trang, có thấy từ chỗ bấm Lưu không
  await shot("73_luu_loi", async () => { await page.locator(".landing-panel form button[type=submit], .landing-panel .is-primary").first().click(); await page.waitForTimeout(800); }); await m("status", ".landing-status, .landing-status span");
  await go("/dashboard/landing"); await shot("74_tab_dangky", () => page.locator(".landing-tab").nth(4).click());
  // Sự kiện
  await page.route(/\/api\/.*events(\?|$)/, (r) => r.fulfill({ json: { events, next_before_id: null } }));
  await go("/dashboard/tasks/clan/90001"); await shot("80_sukien"); await m("bang sk", ".premium-dark-glass, .premium-table, .event-toolbar-actions button"); await shot("80b_phai", () => page.evaluate(() => { document.querySelectorAll(".premium-dark-glass,.premium-table").forEach((e) => (e.scrollLeft = 9999)); }));
  await shot("81_them_sk", () => page.locator(".event-toolbar-actions .task-btn-primary").click()); await m("modal sk", ".task-modal-card"); await page.locator(".task-modal-head .task-icon-btn").click().catch(() => {});
  await shot("82_ai", () => page.locator(".event-toolbar-actions .task-btn-ghost").first().click()); await page.locator(".task-modal-head .task-icon-btn").click().catch(() => {});
  await shot("83_luutru", () => page.locator(".event-toolbar-actions .task-btn-ghost").nth(1).click()); await page.locator(".task-modal-head .task-icon-btn").click().catch(() => {});
  await shot("84_chitiet_sk", () => page.locator(".premium-table tbody tr").first().click()); await page.screenshot({ path: path.join(dir, "84_full.png"), fullPage: true });
  await shot("85_giao_viec", () => page.locator(".event-action-buttons .task-btn-ghost").first().click()); await page.locator(".task-modal-head .task-icon-btn").click().catch(() => {});
  await shot("86_sua_sk", () => page.locator(".event-action-buttons .task-btn-ghost").nth(1).click()); await m("modal suask", ".task-modal-card"); await shot("87_xoa_sk", () => page.locator(".task-modal-card .task-btn-danger").click({ timeout: 4000 })); await page.locator(".modal-btn-cancel").click({ timeout: 2000 }).catch(() => {});
  // CSS lan giữa các trang khi đi trong SPA: đã qua trang Sự kiện rồi sang Tài khoản/Bài viết
  await go("/dashboard"); if (width > 1100) { for (const [n, u] of [["Tài khoản", 0], ["Sự kiện", 0], ["Tài khoản", 1], ["Gia phả", 0], ["Bài viết", 1]]) { await page.locator(".portal-nav-link", { hasText: n }).click(); await page.waitForTimeout(1200); await m(`SPA ${n} ${u}`, ".page-header h1, .admin-sidebar"); await shot(`90_spa_${n.replace(/\s/g, "")}_${u}`); } }
  fs.writeFileSync(path.join(dir, "ket-qua.json"), JSON.stringify({ res, blocked, log }, null, 1)); await ctx.close();
});
