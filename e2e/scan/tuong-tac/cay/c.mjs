import fs from "node:fs"; import path from "node:path"; import { start, open, TREE, OUT } from "./lib.mjs";
const src = fs.readFileSync(new URL("./b.mjs", import.meta.url), "utf8"); const pre = src.slice(src.indexOf("const P = []"), src.indexOf("const b = await"));
const DATA = JSON.parse(new Function("console", pre + "; return DATA;")({ log() {} }));
const b = await start(); const T = async (n, f) => { try { await f(); } catch (e) { console.log("LỖI", n, e.message.slice(0, 250)); } };
const css = (page, sel, props) => page.evaluate(([s, ps]) => { const e = document.querySelector(s); if (!e) return null; const c = getComputedStyle(e), r = e.getBoundingClientRect(); return { rect: [r.left, r.top, r.width, r.height].map(Math.round), ...Object.fromEntries(ps.map((p) => [p, c[p]])) }; }, [sel, props]);
// 1. Khối chứa của hộp thoại (position: fixed) ở từng vai
for (const [role, vp] of [["member", "m390"], ["manager", "m390"], ["member", "d1280"]]) await T("khoi " + role, async () => {
  const { ctx, page } = await open(b, role, vp, "c"); await page.goto(TREE[role]); await page.waitForSelector(".fte-cardName"); await page.waitForTimeout(1200);
  console.log(role, vp, "tổ tiên tạo khối chứa/xếp lớp:", JSON.stringify(await page.evaluate(() => { const o = []; for (let e = document.querySelector(".fte-shell"); e && e !== document.documentElement; e = e.parentElement) { const c = getComputedStyle(e); const w = {}; for (const k of ["transform", "filter", "backdropFilter", "perspective", "willChange", "contain", "isolation", "containerType"]) if (!["none", "auto", "normal", "", undefined].includes(c[k])) w[k] = c[k]; if (c.zIndex !== "auto") w.z = c.zIndex; if (Object.keys(w).length) o.push([e.className, w, c.position]); } return o; })));
  if (role === "member") { // bấm vùng tải ảnh ở chế độ chỉ xem
    await page.locator(".fte-personCard").filter({ hasText: "Mai" }).first().click(); await page.waitForTimeout(500);
    const fc = page.waitForEvent("filechooser", { timeout: 2500 }).then(() => "MỞ hộp chọn tệp", () => "không mở"); await page.getByText("Tải ảnh lên").first().click({ timeout: 2000 }).catch((e) => console.log("click:", e.message.slice(0, 100))); console.log(role, vp, "bấm Tải ảnh lên:", await fc);
    console.log("nút trong hồ sơ:", JSON.stringify(await page.locator(".fte-inspector button").evaluateAll((l) => l.map((e) => (e.getAttribute("aria-label") || e.innerText) + (e.disabled ? " (khóa)" : "")))));
    await page.keyboard.press("Escape"); }
  await ctx.close(); });
// 2. Nút cuối của hộp thoại xuất ảnh / thêm người; bàn phím; nhãn đời; thẻ dọc
for (const vp of ["m390", "d1280", "t768"]) await T("manager " + vp, async () => {
  const { ctx, page, shot } = await open(b, "manager", vp, "c"); await page.goto(TREE.manager); await page.waitForSelector(".fte-cardName"); await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector(".fte-shell").scrollIntoView());
  const act = async (n) => { if (vp === "m390") { await page.locator(".fte2-fab").click(); await page.locator(".fte2-speedDialAction").filter({ hasText: n }).click(); } else if (n === "Xuất ảnh") await page.locator('.fte2-toolbarActions [title*="uất"]').first().click(); else await page.getByRole("button", { name: n }).first().click(); await page.waitForTimeout(400); };
  for (const n of ["Xuất ảnh", "Thêm người"]) { await act(n); await page.evaluate(() => { for (const e of document.querySelectorAll(".fte-modal, .fte-modal *")) if (e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY)) e.scrollTop = 99999; }); await shot("cuoi_" + (n === "Xuất ảnh" ? "xuat" : "them")); await page.keyboard.press("Escape"); await page.waitForTimeout(300); console.log(vp, n, "Escape đóng:", (await page.locator(".fte-modal").count()) === 0); if (await page.locator(".fte-modal").count()) await page.locator(".fte-modal .fte-iconButton").first().click(); }
  if (vp !== "m390") { await page.locator(".fte-personCard").first().focus(); await shot("focus"); }
  if (vp === "m390") { await page.locator(".fte2-fab").click(); await page.locator(".fte2-speedDialAction").last().click(); } else await page.locator(".fte2-toolbarActions .fte2-menuWrap button").last().click();
  await page.waitForTimeout(400); await page.getByRole("button", { name: /^\S*\s*Hiện$/ }).last().click(); await page.getByRole("button", { name: /Thẻ dọc/ }).click(); await page.waitForTimeout(300); await page.keyboard.press("Escape"); await shot("nhandoi_thedoc", 900);
  if (vp === "m390") { await page.locator(".fte2-fab").click(); await page.locator(".fte2-speedDialAction").last().click(); } else await page.locator(".fte2-toolbarActions .fte2-menuWrap button").last().click();
  await page.getByRole("button", { name: /Kiểm tra cây/ }).click().catch(() => page.getByText("Kiểm tra cây").click()); await shot("kiemtra", 900); await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  await ctx.close(); });
// 3. Sổ gia phả: thật, lọc nhánh, in ra PDF; và sổ dài bằng dữ liệu giả thay phản hồi GET
for (const [role, vp] of [["manager", "d1280"], ["member", "m390"]]) for (const big of [false, true]) await T(`so ${role} ${vp} ${big}`, async () => {
  const { ctx, page, shot, detect } = await open(b, role, vp, big ? "so48" : "so");
  if (big) await page.route(role === "manager" ? /\/manager\/tree(\?|$)/ : /\/member\/dashboard(\?|$)/, async (r) => { const res = await r.fetch(); const j = await res.json(); const o = j.data?.treeMembers ? j.data : j; Object.assign(o, { treeMembers: DATA.people, families: DATA.families, children: DATA.children }); await r.fulfill({ response: res, json: j }); });
  await page.goto(role === "manager" ? "/manager/genealogy-book" : "/user/genealogy-book"); await page.waitForSelector(".gb-book", { timeout: 15000 }); await shot("dau"); await detect("so"); console.log("số người", await page.locator(".gb-person").count());
  if (big) { await page.locator(".gb-index").scrollIntoViewIfNeeded(); await page.evaluate(() => document.querySelector(".gb-index").scrollIntoView()); await shot("mucluc"); await page.screenshot({ path: path.join(OUT, `so48_${vp}_${role}_catrang.png`), fullPage: true }); await page.goto(TREE[role]); await page.waitForSelector(".fte-cardName"); await page.waitForTimeout(1500); await page.evaluate(() => document.querySelector(".fte-shell").scrollIntoView()); await shot("cay"); }
  else { console.log("lựa chọn nhánh", await page.locator(".gb-field select option").allInnerTexts()); await page.locator(".gb-check input").check(); await shot("consong"); await page.locator(".gb-check input").uncheck(); }
  if (big) { await page.goto(role === "manager" ? "/manager/genealogy-book" : "/user/genealogy-book"); await page.waitForSelector(".gb-book"); }
  await page.waitForTimeout(500); await page.pdf({ path: path.join(OUT, `in_${big ? 48 : 5}_${vp}_${role}.pdf`), preferCSSPageSize: true, printBackground: false }); await ctx.close(); });
await b.close();
