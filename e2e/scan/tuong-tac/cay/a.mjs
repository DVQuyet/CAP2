import { start, open, TREE, VP } from "./lib.mjs";
const only = process.argv[2]; const b = await start();
const run = async (role, vp) => {
  const { ctx, page, step, detect, tag } = await open(b, role, vp, "a");
  const m = vp === "m390";
  await page.goto(TREE[role]); await page.waitForSelector(".fte-cardName", { timeout: 20000 }); await page.waitForTimeout(1500);
  const toTree = () => page.evaluate(() => document.querySelector(".fte-shell").scrollIntoView({ block: "start" }));
  await step("00_dau", async () => {});
  await step("01_cay", toTree); await detect("cay");
  console.log("  [đo]", tag, JSON.stringify(await page.evaluate(() => {
    const r = (s) => [...document.querySelectorAll(s)].slice(0, 3).map((e) => { const x = e.getBoundingClientRect(); return [s, Math.round(x.left), Math.round(x.top), Math.round(x.width), Math.round(x.height)].join(" "); });
    const n = document.querySelector(".fte-cardName"), c = document.querySelector(".fte2-toolbar .fte2-chipText"), k = document.querySelector(".fte-canvas"); const s = n.getBoundingClientRect().width / n.offsetWidth;
    return { rects: [".fte-shell", ".tree-canvas-container", ".genealogy-management", ".tree-container", ".fte2-toolbar", ".fte-viewport", ".fte2-zoom", ".fte2-fab", ".fte2-mSearchFab", ".portal-menu-button", ".ai-chat-widget button", ".fte-canvasTitleTools"].flatMap(r), scale: s, namePx: parseFloat(getComputedStyle(n).fontSize) * s, canvas: k?.className, chip: c && [c.clientHeight, c.scrollHeight, getComputedStyle(c).lineHeight, getComputedStyle(c).fontSize], scrollH: document.documentElement.scrollHeight };
  })));
  const card = page.locator(".fte-personCard").filter({ hasText: "Mai" }).first();
  if (m) {
    await step("02_timnguoi", async () => { await page.locator(".fte2-mSearchFab").first().click(); }); await detect("timnguoi");
    await step("03_kqtim", async () => { await page.fill('.fte2-sheet input[type="search"]', "Trần"); await page.keyboard.press("Enter"); });
    await page.keyboard.press("Escape");
    await step("04_chonxem", async () => { await page.locator(".tvp-mChip").click(); });
    await page.keyboard.press("Escape");
    await step("05_nutcong", async () => { await page.locator(".fte2-fab").click(); }); await detect("nutcong");
    await step("06_congcu", async () => { await page.locator(".fte2-speedDialAction").last().click(); }); 
    await step("06b_congcu_cuoi", async () => { await page.evaluate(() => { for (const e of document.querySelectorAll(".fte2-sheet, .fte2-sheetBody")) e.scrollTop = 9999; }); });
    await page.keyboard.press("Escape");
  } else {
    await step("02_timnguoi", async () => { await page.locator('.fte2-toolbar input[type="search"]').fill("Trần"); await page.keyboard.press("Enter"); }); await detect("timnguoi");
    await page.locator('.fte2-toolbar input[type="search"]').fill("").catch(() => {});
    await page.locator(".fte-searchForm button").last().click().catch(() => {});
    await step("04_chonxem", async () => { await page.locator(".tvp-chip").click(); });
    await page.keyboard.press("Escape");
    await step("05_bocuc", async () => { await page.getByRole("button", { name: "Bố cục" }).first().click(); });
    await page.keyboard.press("Escape");
    await step("06_congcu", async () => { await page.locator(".fte2-toolbarActions .fte2-menuWrap button").last().click(); }); await detect("congcu");
    await page.keyboard.press("Escape");
    await step("07_re", async () => { await card.hover(); });
  }
  await toTree();
  await step("08_chonthe", async () => { if (m) await card.tap(); else await card.click(); }); await detect("chonthe");
  console.log("  [toolbar thẻ]", tag, JSON.stringify(await page.locator(".fte-cardToolbar button").evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return [e.title, Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)].join(" "); }))));
  await step("09_cuoi_inspector", async () => { await page.evaluate(() => { const e = document.querySelector(".fte-inspector"); if (!e) throw new Error("không có inspector"); e.scrollTop = 99999; }); });
  await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  await step("10_themnguoi", async () => { if (role === "member") throw new Error("bỏ qua"); if (m) { await page.locator(".fte2-fab").click(); await page.locator(".fte2-speedDialAction").filter({ hasText: "Thêm người" }).click(); } else await page.getByRole("button", { name: "Thêm người" }).first().click(); }); await detect("themnguoi");
  await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  await step("11_xuat", async () => { if (m) { await page.locator(".fte2-fab").click(); await page.locator(".fte2-speedDialAction").filter({ hasText: "Xuất ảnh" }).click(); } else await page.locator('.fte2-toolbarActions [title*="uất"]').first().click(); }); await detect("xuat");
  await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  await toTree();
  await step("12_phongto", async () => { for (let i = 0; i < 3; i++) { await page.getByRole("button", { name: "Phóng to", exact: true }).click(); await page.waitForTimeout(250); } });
  await step("13_thunho", async () => { for (let i = 0; i < 7; i++) { await page.getByRole("button", { name: "Thu nhỏ", exact: true }).click(); await page.waitForTimeout(250); } });
  await step("14_toanmanhinh", async () => { await page.getByRole("button", { name: "Toàn màn hình" }).first().click(); await page.waitForTimeout(500); }); await detect("toanmanhinh");
  await ctx.close(); console.log("xong", tag);
};
const jobs = Object.keys(VP).flatMap((v) => ["member", "manager", "admin"].map((r) => [r, v])).filter(([r, v]) => !only || `${v}_${r}`.includes(only));
await Promise.all([0, 1, 2].map(async () => { while (jobs.length) { const j = jobs.shift(); await run(...j).catch((e) => console.log("HỎNG", j, e.message.slice(0, 300))); } }));
await b.close();
