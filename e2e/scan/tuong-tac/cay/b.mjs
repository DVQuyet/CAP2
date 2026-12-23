// Cây nhiều người trên trang xem thử (cổng 5299). Dữ liệu thay bằng cách sửa phản hồi TreePreview.jsx trong trình duyệt, không đụng mã nguồn.
import path from "node:path"; import { chromium } from "@playwright/test"; import { OUT } from "./lib.mjs"; import fs from "node:fs";
fs.mkdirSync(path.join(OUT, "nhieu"), { recursive: true });
const P = [], F = [], C = []; let id = 0;
const p = (n, g, d, b, x = null, e = {}) => { P.push({ id: ++id, clan_id: 1, display_name: n, gender: g, generation: d, birth_date: b, death_date: x, is_living: x ? 0 : 1, ...e }); return id; };
const f = (a, m, kids, e = {}) => { const fid = F.length + 1; F.push({ id: fid, clan_id: 1, father_id: a, mother_id: m, ...e }); kids.forEach((k, i) => C.push({ id: C.length + 1, family_id: fid, person_id: k, sort_order: i + 1 })); };
const to = p("Nguyễn Phúc Hoàng Nguyên Khải Thượng", 1, 1, "1900-01-01", "1970-01-01");
const v1 = p("Tôn Nữ Công Tằng Huyền Trân Quỳnh Hương", 2, 1, "1902-01-01", "1980-01-01"), v2 = p("Trần Thị Hai", 2, 1, "1905-01-01", "1985-01-01"), v3 = p("Lê Thị Ba", 2, 1, "1910-01-01", "1990-01-01");
const g2 = ["Nguyễn Phúc Vĩnh Nghiêm Trường Thượng Khuê", "Nguyễn Thị Phương Nghiêng", "Nguyễn Văn Quyết", "Nguyễn Thị Tuyết Nhung", "Nguyễn Văn Dương", "Nguyễn Văn Khuyến"].map((n, i) => p(n, /Thị/.test(n) ? 2 : 1, 2, `${1925 + i * 3}-01-01`, i < 3 ? "2001-01-01" : null));
f(to, v1, g2.slice(0, 3)); f(to, v2, g2.slice(3, 5)); f(to, v3, g2.slice(5));
const w1 = p("Phạm Thị Nguyệt", 2, 2, "1930-01-01"), w2 = p("Hoàng Thị Ngọc Yến", 2, 2, "1935-01-01");
const h1 = p("Đặng Quang", 1, 2, "1925-01-01"), h2 = p("Vũ Đình Huỳnh", 1, 2, "1928-01-01");
const g3 = Array.from({ length: 9 }, (_, i) => p(["Nguyễn Phúc Ưng Quỳnh Nguyên", "Nguyễn Thị Hằng", "Nguyễn Gia Huy", "Nguyễn Khánh Duyên", "Đặng Văn Long", "Đặng Thị Mỹ", "Vũ Hữu Nghị", "Nguyễn Tuyền", "Nguyễn Giang"][i], i % 2 ? 2 : 1, 3, `${1955 + i}-01-01`));
f(g2[0], w1, g3.slice(0, 2)); f(g2[0], w2, g3.slice(2, 4)); f(h1, g2[1], g3.slice(4, 6)); f(h2, g2[1], g3.slice(6, 7)); f(g2[2], null, g3.slice(7, 9));
let par = g3[0]; for (let d = 4; d <= 11; d++) { const s = p(`Trần Thị Quyên ${d}`, 2, d - 1, `${1885 + d * 25}-01-01`); const k = Array.from({ length: d % 3 + 1 }, (_, i) => p(`Nguyễn Quang Nghĩa ${d}.${i + 1}`, 1, d, `${1885 + d * 25 + 20}-01-01`)); f(par, s, k); par = k[0]; }
const DATA = JSON.stringify({ people: P, families: F, children: C }); console.log(P.length, "người");
const b = await chromium.launch();
const cases = [["da_h", "theme=traditional&expand=1"], ["da_v", "theme=traditional&orient=vertical&expand=1"], ["da_tq", "theme=modern&mode=overview&expand=1"], ["n120", "n=120"]];
for (const [w, h] of [[1280, 800], [390, 844], [768, 1024]]) for (const [n, q] of cases) {
  const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 800, isMobile: w < 800, deviceScaleFactor: 1 }); const g = await c.newPage(); g.setDefaultTimeout(6000);
  g.on("pageerror", (e) => console.log("pageerror", n, e.message.slice(0, 200)));
  await g.route("**/src/dev/TreePreview.jsx*", async (r) => { const res = await r.fetch(); let t = await res.text(); if (!n.startsWith("n")) { const t2 = t.replace(/\{\s*people,\s*families,\s*children\s*\}\s*;/, () => `${DATA};`); if (t2 === t) console.log("KHÔNG thay được dữ liệu"); t = t2; } await r.fulfill({ response: res, body: t }); });
  await g.goto(`http://localhost:5299/dev/tree-preview.html?${q}`); await g.waitForSelector(".fte-cardName", { timeout: 20000 }).catch(() => console.log("không thấy thẻ", w, n)); await g.waitForTimeout(1500);
  const S = (x) => g.screenshot({ path: path.join(OUT, "nhieu", `${w}_${n}_${x}.png`) });
  await S("1mo");
  await g.getByRole("button", { name: "Vừa màn hình" }).first().click().catch(() => {}); await g.waitForTimeout(700); await S("2vua");
  const M = await g.evaluate(() => {
    const cards = [...document.querySelectorAll(".fte-personCard,.fte-coupleCard,.fte-referenceCard")].map((e) => { const r = e.getBoundingClientRect(); return { n: e.innerText.replace(/\s+/g, " ").slice(0, 40), l: r.left, t: r.top, r: r.right, b: r.bottom }; });
    const over = []; for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) { const a = cards[i], c = cards[j]; if (Math.min(a.r, c.r) - Math.max(a.l, c.l) > 1 && Math.min(a.b, c.b) - Math.max(a.t, c.t) > 1) over.push([a.n, c.n]); }
    const thru = {}; for (const e of document.querySelectorAll("path.fte-line")) { const len = e.getTotalLength(), m = e.getScreenCTM(); for (let k = 0; k <= 200; k++) { const q = e.getPointAtLength(len * k / 200).matrixTransform(m); for (const c of cards) { const px = (c.r - c.l) * 0.03; if (q.x > c.l + px && q.x < c.r - px && q.y > c.t + px && q.y < c.b - px) thru[e.getAttribute("class") + " | " + c.n] = (thru[e.getAttribute("class") + " | " + c.n] || 0) + 1; } } }
    const clip = [...document.querySelectorAll(".fte-cardName")].filter((e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).map((e) => `${e.innerText.replace(/\n/g, "|")} ${e.clientWidth}x${e.clientHeight}/${e.scrollWidth}x${e.scrollHeight}`);
    const nm = document.querySelector(".fte-cardName");
    return { cards: cards.length, zoom: document.querySelector(".fte2-zoom")?.innerText.match(/\d+%/)?.[0], cls: document.querySelector(".fte-canvas")?.className, tenPx: nm && parseFloat(getComputedStyle(nm).fontSize) * nm.getBoundingClientRect().width / nm.offsetWidth, over: over.slice(0, 8), nOver: over.length, thru: Object.entries(thru).slice(0, 8), clip: clip.slice(0, 8), nClip: clip.length };
  }); console.log(w, n, JSON.stringify(M));
  if (n === "da_h" || n === "da_v") { for (let i = 0; i < (w > 1000 ? 4 : 5); i++) { await g.getByRole("button", { name: "Phóng to", exact: true }).click().catch(() => {}); await g.waitForTimeout(250); } await S("3gan");
    await g.getByRole("button", { name: "Về thủy tổ" }).first().click().catch((e) => console.log("ve thuy to", e.message.slice(0, 80))); await g.waitForTimeout(900); await S("4thuyto"); }
  await c.close();
}

