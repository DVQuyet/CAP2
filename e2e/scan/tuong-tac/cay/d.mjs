import fs from "node:fs"; import { start, open, TREE } from "./lib.mjs";
const src = fs.readFileSync(new URL("./b.mjs", import.meta.url), "utf8"); const pre = src.slice(src.indexOf("const P = []"), src.indexOf("const b = await"));
const DATA = JSON.parse(new Function("console", pre + "; return DATA;")({ log() {} }));
const b = await start();
for (const [role, vp] of [["member", "m390"], ["manager", "d1280"], ["manager", "m390"]]) { const { ctx, page, shot } = await open(b, role, vp, "d");
  await page.route(role === "manager" ? /\/manager\/tree(\?|$)/ : /\/member\/dashboard(\?|$)/, async (r) => { const res = await r.fetch(); const j = await res.json(); const o = j.data?.treeMembers ? j.data : j; Object.assign(o, { treeMembers: DATA.people, families: DATA.families, children: DATA.children }); await r.fulfill({ response: res, json: j }); });
  await page.goto(role === "manager" ? "/manager/genealogy-book" : "/user/genealogy-book"); await page.waitForSelector(".gb-book"); await page.waitForTimeout(600);
  console.log(role, vp, JSON.stringify(await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, vw: innerWidth, r: [".gb-page", ".gb-toolbar", ".gb-field", ".gb-field select", ".gb-check", ".gb-book"].map((s) => { const x = document.querySelector(s).getBoundingClientRect(); return s + " " + Math.round(x.left) + "→" + Math.round(x.right); }), cuon: [...document.querySelectorAll("*")].filter((e) => e.scrollWidth > e.clientWidth + 4 && e.querySelector(".gb-page")).map((e) => (e.className || e.tagName) + ":" + getComputedStyle(e).overflowX) }))));
  await page.goto(TREE[role]); await page.waitForSelector(".fte-cardName"); await page.waitForTimeout(1500); await page.evaluate(() => document.querySelector(".fte-shell").scrollIntoView());
  if (vp === "d1280") { await page.locator('.fte2-toolbar input[type="search"]').fill("Nguyễn"); await page.keyboard.press("Enter"); await shot("timnguyen"); console.log("kết quả tìm", JSON.stringify(await page.evaluate(() => { const e = document.querySelector(".fte-searchResults"); return [e.children.length, e.clientWidth, e.scrollWidth, getComputedStyle(e).display]; }))); await page.locator(".fte-searchResults button").nth(2).click(); await shot("nhaytoi", 1200); }
  else { const c = page.locator(".fte-personCard").filter({ hasText: "Ba" }).first(); await c.tap().catch(() => {}); await page.waitForTimeout(700); await page.keyboard.press("Escape"); await shot("daChonThe", 500); }
  await ctx.close(); }
await b.close();
