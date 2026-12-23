import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test"; import { detectLayoutIssues } from "../../detect.js";
const here = path.dirname(fileURLToPath(import.meta.url));
export const OUT = path.join(here, "../../out-tuong-tac/cay");
export const accounts = JSON.parse(fs.readFileSync(path.join(here, "../../../accounts.json"), "utf8"));
const HOME = { admin: "/dashboard", manager: "/manager/dashboard", member: "/user/dashboard" };
export const TREE = { admin: "/dashboard/genealogy", manager: "/manager/genealogy", member: "/user/family-tree" };
export const VP = { m390: [390, 844], t768: [768, 1024], d1280: [1280, 800] };
export const start = () => chromium.launch();
export async function open(browser, role, vp, prefix) {
  const [width, height] = VP[vp]; const touch = vp[0] !== "d";
  const ctx = await browser.newContext({ viewport: { width, height }, locale: "vi-VN", hasTouch: touch, isMobile: touch, baseURL: "http://localhost:5180", storageState: `${process.env.STATE_DIR}/state-${role}.json` });
  // Chặn mọi lệnh ghi (trừ đăng nhập) để không đụng DB thử dùng chung.
  await ctx.route("**/*", (r) => { const q = r.request(); if (["GET", "HEAD", "OPTIONS"].includes(q.method()) || /login|refresh|socket\.io/.test(q.url())) return r.fallback(); console.log("  [chặn ghi]", q.method(), q.url().replace(/^https?:\/\/[^/]+/, "")); return r.abort(); });
  const page = await ctx.newPage(); page.setDefaultTimeout(6000);
  const tag = `${prefix}_${vp}_${role}`;
  page.on("pageerror", (e) => console.log("  [pageerror]", tag, e.message.slice(0, 200)));
  page.on("console", (m) => { if (m.type() === "error") console.log("  [console]", tag, m.text().slice(0, 200)); });
  fs.mkdirSync(OUT, { recursive: true });
  const shot = async (n, wait = 500) => { await page.waitForTimeout(wait); await page.screenshot({ path: path.join(OUT, `${tag}_${n}.png`) }); };
  const step = async (n, fn) => { try { await fn(); await shot(n); } catch (e) { console.log("  [bước lỗi]", tag, n, e.message.split("\n")[0].slice(0, 200)); await shot(n + "_LOI").catch(() => {}); } };
  const detect = async (n) => { const d = await page.evaluate(detectLayoutIssues); const o = {}; for (const k of ["overflowX", "covered", "fixedOverlap", "nestedScroll", "smallTargets"]) if (d[k] && (!Array.isArray(d[k]) || d[k].length)) o[k] = d[k]; console.log("  [dò]", tag, n, JSON.stringify(o).slice(0, 1500)); };
  return { ctx, page, shot, step, detect, tag };
}
