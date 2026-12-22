// Hộp thoại của cây gia phả trên trang xem thử (dữ liệu mẫu, không cần Backend): xuất ảnh và "Chọn thao tác".
// Kiểm tên hộp thoại cho trình đọc màn hình, focus vào trong khi mở, Esc đóng, trạng thái nút chọn (aria-pressed).
import { test, expect } from "@playwright/test";

const SUBMIT = "Xuất";
const isPhone = (testInfo) => testInfo.project.name === "dien-thoai";

test.beforeEach(async ({ page }) => {
  await page.goto("/dev/tree-preview.html");
  await expect(page.locator(".fte-cardName").first()).toBeVisible();
});

async function openExport(page, testInfo) {
  if (isPhone(testInfo)) {
    await page.locator(".fte2-speedDial .fte2-fab").click();
    const action = page.locator(".fte2-speedDialAction").filter({ hasText: "Xuất ảnh" });
    await action.click();
    return null;
  }
  const opener = page.getByRole("button", { name: "Xuất ảnh" }).first();
  await opener.click();
  return opener;
}

test("hộp thoại xuất ảnh có tên, focus ở trong, nút chọn báo trạng thái, Esc đóng", async ({ page }, testInfo) => {
  const opener = await openExport(page, testInfo);
  const dialog = page.getByRole("dialog", { name: "Xuất ảnh cây gia phả" });
  await expect(dialog).toBeVisible();
  await expect.poll(() => dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);

  const formats = dialog.getByRole("group", { name: "Định dạng" });
  const png = formats.getByRole("button", { name: "PNG" });
  const svg = formats.getByRole("button", { name: "SVG" });
  await expect(png).toHaveAttribute("aria-pressed", "true");
  await svg.click();
  await expect(svg).toHaveAttribute("aria-pressed", "true");
  await expect(png).toHaveAttribute("aria-pressed", "false");
  if (isPhone(testInfo)) {
    const box = await svg.boundingBox();
    expect(box.height, "nút định dạng đủ cao để chạm").toBeGreaterThanOrEqual(44);
  }
  // Chữ của biểu tượng (ligature "download") không được lọt vào tên nút.
  await expect(dialog.locator(".fte-modalFooter .fte-primaryButton")).toHaveAccessibleName(SUBMIT);

  for (let index = 0; index < 25; index += 1) await page.keyboard.press("Tab");
  expect(await dialog.evaluate((node) => node.contains(document.activeElement)), "Tab không thoát khỏi hộp thoại").toBe(true);

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  if (opener) await expect(opener).toBeFocused();
});

test("chạm một người trong thẻ đôi mở hộp thoại Chọn thao tác có tên, Esc đóng", async ({ page }, testInfo) => {
  test.skip(!isPhone(testInfo), "Trên máy tính bấm thẻ mở bảng thông tin, không mở hộp thoại này");
  await page.locator(".fte-cardName", { hasText: "Bình" }).first().click();
  const dialog = page.getByRole("dialog", { name: /Chọn thao tác.*Nguyễn Văn Bình/ });
  await expect(dialog).toBeVisible();
  await expect.poll(() => dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});
