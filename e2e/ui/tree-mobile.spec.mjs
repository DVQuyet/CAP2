// Bảng điều khiển cây gia phả trên điện thoại (trang xem thử dev/tree-preview.html, dữ liệu mẫu, không cần Backend):
// mở bảng "Tìm người"/xem cây, focus vào bảng, gõ tìm không mất focus, Esc/nền mờ đóng và trả focus về nút đã mở.
import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "dien-thoai", "Bảng trượt chỉ có ở màn hẹp");
  await page.goto("/dev/tree-preview.html");
  await expect(page.locator(".fte-cardName").first()).toBeVisible();
});

test("bảng Tìm người: focus vào bảng, gõ không mất focus, Esc đóng và trả focus", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const opener = page.locator(".tvp-mTop").getByRole("button", { name: "Tìm người" });
  await expect(opener).toHaveAttribute("aria-expanded", "false");
  await opener.click();

  const sheet = page.getByRole("dialog", { name: "Tìm người" });
  await expect(sheet).toBeVisible();
  await expect(opener).toHaveAttribute("aria-expanded", "true");
  await expect.poll(() => sheet.evaluate((node) => node.contains(document.activeElement))).toBe(true);

  const input = sheet.getByRole("searchbox");
  await input.click();
  await input.pressSequentially("Bình", { delay: 30 });
  await expect(input).toHaveValue("Bình");
  await expect(input, "gõ tìm không bị bảng giật focus").toBeFocused();
  await input.press("Enter");
  await expect(sheet.locator(".fte-searchResults button").first()).toBeVisible();
  const row = await sheet.locator(".fte-searchResults button").first().boundingBox();
  expect(row.height, "dòng kết quả đủ cao để chạm").toBeGreaterThanOrEqual(44);

  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(opener).toHaveAttribute("aria-expanded", "false");
  await expect(opener).toBeFocused();
  expect(errors).toEqual([]);
});

test("bảng xem cây: Tab không thoát ra ngoài bảng, chạm nền mờ thì đóng", async ({ page }) => {
  const opener = page.locator(".tvp-mTop .tvp-mChip");
  await opener.click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  for (let index = 0; index < 12; index += 1) {
    await page.keyboard.press("Tab");
    expect(await sheet.evaluate((node) => node.contains(document.activeElement)), `Tab lần ${index + 1} vẫn ở trong bảng`).toBe(true);
  }
  await page.locator(".fte2-sheetBackdrop").click({ position: { x: 20, y: 20 } });
  await expect(sheet).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test("nút (+) bung thao tác, Esc thu lại; mục Thêm công cụ mở bảng công cụ", async ({ page }) => {
  const fab = page.locator(".fte2-speedDial .fte2-fab");
  await fab.click();
  await expect(fab).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(fab).toHaveAttribute("aria-expanded", "false");

  await fab.click();
  await page.locator(".fte2-speedDialAction").filter({ hasText: "Thêm công cụ" }).click();
  const sheet = page.getByRole("dialog", { name: "Thêm công cụ" });
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
});
