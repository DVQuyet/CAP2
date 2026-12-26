import { test, expect } from "@playwright/test";

async function expectLanguage(page, language, label) {
  await expect(page.locator("html")).toHaveAttribute("lang", language);
  await expect(page.locator("#site-menu").getByRole("button", { name: label, exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("app_language"))).toBe(language);
}

test("đổi sang tiếng Anh trên trang chủ, tải lại vẫn là tiếng Anh", async ({ page }) => {
  await page.goto("/");
  const menu = page.locator("#site-menu");
  await expect(menu.getByRole("button", { name: "Đăng nhập" })).toBeVisible();
  await menu.getByRole("button", { name: "Đổi ngôn ngữ: English" }).click();
  await expectLanguage(page, "en", "Log in");
  await page.reload();
  await expectLanguage(page, "en", "Log in");
});

test("chuyển từ tiếng Anh về tiếng Việt và giữ sau khi tải lại", async ({ page }) => {
  await page.goto("/");
  const menu = page.locator("#site-menu");
  await menu.getByRole("button", { name: "Đổi ngôn ngữ: English" }).click();
  await expectLanguage(page, "en", "Log in");
  await menu.getByRole("button", { name: "Switch language: Vietnamese" }).click();
  await expectLanguage(page, "vi", "Đăng nhập");
  await page.reload();
  await expectLanguage(page, "vi", "Đăng nhập");
});
