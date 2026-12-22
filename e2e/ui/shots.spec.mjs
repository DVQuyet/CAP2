// Chụp ảnh các màn hình trọng tâm (trợ lý AI, cây gia phả, xuất ảnh cây) trên trang xem thử, ở cả 390x844 và 1280x800.
// Chỉ chạy khi có biến UI_SHOTS_DIR (thư mục ra), ví dụ:
//   cd e2e && UI_SHOTS_DIR=../docs/anh/ui-2212 npx playwright test --config playwright.ui.config.mjs shots
import path from "node:path";
import { test, expect } from "@playwright/test";

const OUT = process.env.UI_SHOTS_DIR;
test.skip(!OUT, "Đặt UI_SHOTS_DIR để chụp ảnh");

const width = (testInfo) => (testInfo.project.name === "dien-thoai" ? 390 : 1280);
const save = (page, testInfo, name) => page.screenshot({ path: path.resolve(OUT, `${width(testInfo)}_${name}.png`) });

async function openChat(page, state) {
  await page.goto(`/dev/chat-preview.html?state=${state}`);
  await expect(page.getByRole("dialog", { name: /trợ lý/i })).toBeVisible();
  await expect(page.locator(".ai-chat-input textarea")).toBeEnabled();
  await page.evaluate(() => document.fonts.ready);
}

test("trợ lý AI: câu trả lời, hỏi lại, mất mạng, có tin mới", async ({ page, context }, testInfo) => {
  await openChat(page, "full");
  await save(page, testInfo, "chat_full");
  await openChat(page, "clarify");
  await save(page, testInfo, "chat_clarify");
  await openChat(page, "answer");
  await context.setOffline(true);
  await page.locator(".ai-chat-input textarea").fill("Ông Khải sinh năm nào?");
  await page.locator(".ai-chat-input textarea").press("Enter");
  await expect(page.locator(".ai-error-head")).toBeVisible();
  await save(page, testInfo, "chat_offline");
  await context.setOffline(false);
  await openChat(page, "long");
  await page.evaluate(() => {
    const original = window.fetch;
    window.fetch = (input, init) => new Promise((resolve) => setTimeout(resolve, 800)).then(() => original(input, init));
  });
  await page.locator(".ai-chat-input textarea").fill("Ông Khải sinh năm nào?");
  await page.locator(".ai-chat-input textarea").press("Enter");
  await page.locator(".ai-chat-messages").evaluate((node) => { node.scrollTop = 0; });
  await expect(page.locator(".ai-scroll-latest-badge")).toBeVisible();
  await save(page, testInfo, "chat_tin-moi");
});

test("cây gia phả, bảng điều khiển và hộp thoại xuất ảnh", async ({ page }, testInfo) => {
  const mobile = testInfo.project.name === "dien-thoai";
  await page.goto("/dev/tree-preview.html");
  await expect(page.locator(".fte-cardName").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);
  await save(page, testInfo, "cay");
  if (mobile) {
    await page.locator(".tvp-mTop").getByRole("button", { name: "Tìm người" }).click();
    await page.getByRole("searchbox").fill("Nguyễn");
    await page.getByRole("searchbox").press("Enter");
    await save(page, testInfo, "cay_tim-nguoi");
    await page.keyboard.press("Escape");
    await page.locator(".fte2-speedDial .fte2-fab").click();
    await save(page, testInfo, "cay_nut-cong");
    await page.locator(".fte2-speedDialAction").filter({ hasText: "Xuất ảnh" }).click();
  } else {
    await page.getByRole("button", { name: "Xuất ảnh" }).first().click();
  }
  await expect(page.locator(".fte-exportModal")).toBeVisible();
  await save(page, testInfo, "xuat-anh");
});
