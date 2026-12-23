import fs from "node:fs"; import path from "node:path"; import { chromium } from "@playwright/test"; import { OUT } from "./lib.mjs";
const src = fs.readFileSync(new URL("./b.mjs", import.meta.url), "utf8"); const pre = src.slice(src.indexOf("const P = []"), src.indexOf("const b = await"));
const DATA = new Function("console", pre + "; return DATA;")({ log() {} });
const b = await chromium.launch(); const O = path.join(OUT, "nhieu");
for (const [n, q, w] of [["h", "orient=horizontal", 1280], ["v", "orient=vertical", 1280], ["h", "orient=horizontal", 390]]) {
  const c = await b.newContext({ viewport: { width: w, height: w > 500 ? 800 : 844 }, deviceScaleFactor: 2, isMobile: w < 500, hasTouch: w < 500 }); const g = await c.newPage(); g.setDefaultTimeout(5000);
  await g.route("**/src/dev/TreePreview.jsx*", async (r) => { const res = await r.fetch(); await r.fulfill({ response: res, body: (await res.text()).replace(/\{\s*people,\s*families,\s*children\s*\}\s*;/, () => `${DATA};`) }); });
  await g.goto(`http://localhost:5299/dev/tree-preview.html?theme=traditional&expand=1&${q}`); await g.waitForSelector(".fte-cardName"); await g.waitForTimeout(1500);
  const S = (x) => g.screenshot({ path: path.join(O, `ct_${w}_${n}_${x}.png`) });
  await S("mo");
  console.log(w, n, JSON.stringify(await g.evaluate(() => { const ps = [...document.querySelectorAll(".fte-lines path")]; return { soPath: ps.length, lop: [...new Set(ps.map((e) => e.getAttribute("class")))], d: ps.filter((e) => /fte-line /.test(e.getAttribute("class") + " ")).slice(0, 14).map((e) => e.getAttribute("class") + ": " + e.getAttribute("d")), the: [...document.querySelectorAll(".fte-personCard,.fte-coupleCard")].slice(0, 14).map((e) => e.innerText.replace(/\s+/g, " ").slice(0, 30) + " " + e.style.transform + " " + e.offsetWidth + "x" + e.offsetHeight + " " + (e.className.match(/is-(vertical|horizontal)/) || [])[0]) }; })));
  if (w > 500) { // đưa đời 1 vào giữa rồi phóng to vừa phải
    const box = await g.locator(".fte-cardName").first().boundingBox();
    await g.mouse.move(640, 190); for (let i = 0; i < 3; i++) { await g.mouse.wheel(0, -300); await g.waitForTimeout(250); } await S("doi1");
    console.log(await g.locator(".fte2-zoom").innerText().then((t) => t.match(/\d+%/)?.[0]), box);
  }
  await c.close();
}
await b.close();
