import { stat } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { loginAs } from "./helpers.mjs";

async function openExport(page) {
  await loginAs(page, "member");
  await page.goto("/user/family-tree");
  // Lần mở cây đầu tiên Vite còn biên dịch trang, có thể lâu hơn 15 giây mặc định.
  await expect(page.locator(".fte-cardName").first()).toBeVisible({ timeout: 45_000 });
  await page.locator(".fte2-toolbarActions").getByTitle("Xuất ảnh", { exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Xuất cây gia phả" });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function choose(dialog, group, label) {
  const options = dialog.getByRole("group", { name: group, exact: true });
  const button = options.getByRole("button", { name: label, exact: true });
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
}

test("đổi khổ và chiều giấy cập nhật bản xem trước", async ({ page }) => {
  const dialog = await openExport(page);
  const preview = dialog.getByRole("region", { name: "Xem trước bố cục" });
  await choose(dialog, "Khổ giấy", "A4");
  await choose(dialog, "Chiều giấy", "Dọc");
  await expect(preview).toContainText("A4 dọc");
  await choose(dialog, "Khổ giấy", "A3");
  await choose(dialog, "Chiều giấy", "Ngang");
  await expect(preview).toContainText("A3 ngang");
});

test("số tờ A4 trong tóm tắt khớp với sơ đồ ghép", async ({ page }) => {
  const dialog = await openExport(page);
  await choose(dialog, "Khổ giấy", "A4");
  await choose(dialog, "Chiều giấy", "Ngang");
  await choose(dialog, "Số tờ", "Ghép nhiều tờ");
  const preview = dialog.getByRole("region", { name: "Xem trước bố cục" });
  const map = preview.getByRole("img", { name: /Sơ đồ ghép/ });
  await expect(map).toBeVisible();
  const sheets = await map.locator("rect").count();
  expect(sheets).toBeGreaterThan(0);
  await expect(map).toHaveAccessibleName(`Sơ đồ ghép ${sheets} tờ`);
  await expect(preview.locator("strong")).toHaveText(`${sheets} tờ A4 ngang và một tờ hướng dẫn ghép`);
});

test("xuất PNG vừa cây tải tệp có tên dòng họ và dữ liệu", async ({ page }) => {
  const dialog = await openExport(page);
  await choose(dialog, "Khổ giấy", "Vừa cây");
  await choose(dialog, "Định dạng", "PNG");
  await choose(dialog, "Độ nét", "1x");
  const pending = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Xuất", exact: true }).click();
  const download = await pending;
  try {
    expect(download.suggestedFilename()).toMatch(/^gia-pha-e2e-ho-thu-\d{8}-\d{4}\.png$/);
    expect(await download.failure()).toBeNull();
    expect((await stat(await download.path())).size).toBeGreaterThan(0);
  } finally {
    await download.delete();
  }
});
