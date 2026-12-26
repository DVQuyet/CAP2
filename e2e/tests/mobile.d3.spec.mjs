import { test, expect } from "@playwright/test";
import { loginAs } from "./helpers.mjs";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test.beforeEach(async ({ page }) => {
  await loginAs(page, "member");
  await page.goto("/user/family-tree");
  await expect(page.locator(".fte-cardName").first()).toBeAttached();
});

test("mở menu thành viên, Esc đóng và trả focus về nút mở", async ({ page }) => {
  const opener = page.locator(".portal-menu-button");
  await expect(opener).toHaveAttribute("aria-expanded", "false");
  await opener.tap();
  await expect(opener).toHaveAttribute("aria-expanded", "true");
  const link = page.locator('.portal-nav a[href="/user/family-tree"]');
  await expect(link).toHaveAttribute("aria-current", "page");
  await expect(link).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(opener).toHaveAttribute("aria-expanded", "false");
  await expect(link).not.toBeInViewport();
  await expect(opener).toBeFocused();
});

test("khung cây nằm trong màn hình và trang không tràn ngang", async ({ page }) => {
  const tree = page.locator(".fte-shell");
  await expect(tree).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await expect.poll(() => tree.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const root = document.documentElement;
    return Math.max(root.scrollWidth - root.clientWidth, -rect.left, rect.right - root.clientWidth);
  })).toBeLessThanOrEqual(1);
});

test("cuộn đến tùy chọn cuối của hộp thoại và chạm được nút Xuất", async ({ page }) => {
  const dial = page.locator(".fte2-speedDial");
  await dial.locator(".fte2-fab").tap();
  await dial.getByRole("button", { name: "Xuất ảnh" }).tap();
  const dialog = page.getByRole("dialog", { name: "Xuất cây gia phả" });
  const grid = dialog.locator(".fte-exportGrid");
  const last = grid.locator(".fte-exportAppearance summary");
  await expect(grid).toBeVisible();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 0.95 });
  expect(await grid.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
  const submit = dialog.getByRole("button", { name: "Xuất", exact: true });
  await expect(submit).toBeInViewport({ ratio: 0.95 });
  await submit.tap({ trial: true });
  await dialog.locator(".fte-modalFooter .fte-ghostButton").tap();
  await expect(dialog).toHaveCount(0);
});
