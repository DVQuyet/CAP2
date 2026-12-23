// Quét mọi trang ở 3 vai trò + khách, 2 cỡ màn hình. Mỗi trang: chụp ảnh cả trang, chạy detect.js, ghi lỗi console/mạng.
// Chạy khi 3 máy chủ đã bật sẵn (LLM giả :4010, Backend :3100 trên cap2_test, Vite :5180):
//   cd e2e && npx playwright test --config scan/playwright.scan.config.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "@playwright/test";
import { accounts } from "../tests/helpers.mjs";
import { detectLayoutIssues } from "./detect.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = process.env.SCAN_OUT || path.join(here, "out");

const ROUTES = {
  guest: ["/", "/tinh-nang", "/loi-ich", "/tin-tuc", "/huong-dan", "/privacy-policy", "/terms", "/delete-data", "/login", "/register", "/clan-register", "/forgot", "/waiting", "/account-disabled", "/invite/accept", "/trang-khong-co"],
  member: ["/user/dashboard", "/user/family-tree", "/user/genealogy-book", "/user/posts", "/user/time-capsule", "/user/tasks", "/user/submissions", "/user/profile", "/user/fund", "/user/calendar"],
  manager: ["/manager/dashboard", "/manager/account", "/manager/invitations", "/manager/genealogy", "/manager/genealogy-book", "/manager/duplicates", "/manager/tasks", "/manager/time-capsule", "/manager/posts", "/manager/pending", "/manager/billing", "/manager/fund", "/manager/calendar"],
  admin: ["/dashboard", "/dashboard/genealogy", "/dashboard/posts", "/dashboard/tasks", "/dashboard/members", "/dashboard/landing", "/dashboard/invitations", "/dashboard/billing", "/dashboard/calendar"],
};
const VIEWPORTS = { m390: { width: 390, height: 844 }, d1280: { width: 1280, height: 800 }, m360: { width: 360, height: 640 }, t768: { width: 768, height: 1024 }, l1024: { width: 1024, height: 768 }, w1920: { width: 1920, height: 1080 } };
const HOME = { admin: "/dashboard", manager: "/manager/dashboard", member: "/user/dashboard" };

const slug = (route) => route.replace(/^\//, "").replace(/[^a-z0-9]+/gi, "_") || "home";

async function login(page, role) {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(accounts[role].email);
  await page.locator('input[name="password"]').fill(accounts.password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(new RegExp(HOME[role].replace(/\//g, "\\/")), { timeout: 30_000 });
}

async function settle(page) {
  await page.waitForLoadState("networkidle", { timeout: 12_000 }).catch(() => {});
  await page.waitForTimeout(700);
}

for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
  for (const [role, routes] of Object.entries(ROUTES)) {
    test(`${vpName} ${role}`, async ({ browser }) => {
      test.setTimeout(15 * 60_000);
      const context = await browser.newContext({ viewport, locale: "vi-VN", hasTouch: /^[mt]/.test(vpName), isMobile: /^[mt]/.test(vpName) });
      const page = await context.newPage();
      const dir = path.join(OUT, vpName, role);
      fs.mkdirSync(dir, { recursive: true });
      let log = { console: [], pageErrors: [], badRequests: [] };
      page.on("console", (msg) => { if (msg.type() === "error") log.console.push(msg.text().slice(0, 300)); });
      page.on("pageerror", (error) => log.pageErrors.push(String(error.message).slice(0, 300)));
      page.on("response", (res) => { if (res.status() >= 400) log.badRequests.push(`${res.status()} ${res.request().method()} ${res.url().replace(/^https?:\/\/[^/]+/, "").slice(0, 120)}`); });
      if (role !== "guest") await login(page, role);

      const results = [];
      for (const route of routes) {
        log = { console: [], pageErrors: [], badRequests: [] };
        const entry = { route, role, viewport: vpName };
        try {
          await page.goto(route, { waitUntil: "domcontentloaded" });
          await settle(page);
          entry.finalUrl = new URL(page.url()).pathname;
          entry.title = await page.title();
          entry.errorBoundary = (await page.getByText("Trang này gặp sự cố").count()) > 0;
          entry.top = await page.evaluate(detectLayoutIssues);
          await page.screenshot({ path: path.join(dir, `${slug(route)}.png`), fullPage: true });
          // Cuộn xuống giữa và cuối trang để bắt phần tử ghim đè nội dung.
          const height = await page.evaluate(() => document.documentElement.scrollHeight);
          if (height > viewport.height * 1.5) {
            await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
            await page.waitForTimeout(400);
            const bottom = await page.evaluate(detectLayoutIssues);
            entry.bottom = { covered: bottom.covered, fixedOverlap: bottom.fixedOverlap };
            await page.screenshot({ path: path.join(dir, `${slug(route)}__cuoi.png`) });
          }
        } catch (error) {
          entry.scanError = String(error.message).slice(0, 300);
        }
        entry.log = log;
        results.push(entry);
      }
      fs.writeFileSync(path.join(dir, "ket-qua.json"), JSON.stringify(results, null, 1));
      await context.close();
    });
  }
}
