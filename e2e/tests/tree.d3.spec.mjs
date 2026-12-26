import { test, expect } from "@playwright/test";
import { accounts, loginAs } from "./helpers.mjs";

const grandson = "Trần Văn Nam";

function card(page, name) {
  return page.locator(".fte-personCard").filter({ has: page.locator(".fte-cardName", { hasText: name }) });
}

test.beforeEach(async ({ page }) => {
  await loginAs(page, "member");
  await page.goto("/user/family-tree");
  await expect(card(page, grandson)).toBeVisible();
});

// Khung cây ở 1280x800 dài quá mép dưới cửa sổ: thẻ phải được đưa vào giữa phần còn nhìn thấy, không phải giữa cả khung.
test("chọn kết quả tìm kiếm đưa thẻ người cần tìm vào khung nhìn", async ({ page }) => {
  const toolbar = page.locator(".fte2-toolbarSearch");
  const input = toolbar.getByRole("searchbox");
  await input.fill(grandson);
  await input.press("Enter");
  await toolbar.locator(".fte-searchResults").getByRole("button", { name: new RegExp(grandson) }).click();
  const result = card(page, grandson);
  await expect(result).toHaveClass(/is-searchMatch/);
  await expect(result).toHaveClass(/is-selected/);
  await expect(result).toBeInViewport({ ratio: 0.9 });
});

test("thu nhánh của Quản ẩn Nam, mở lại hiện đúng người", async ({ page }) => {
  const parent = card(page, accounts.manager.name);
  const child = card(page, grandson);
  const collapse = parent.getByRole("button", { name: "Thu gọn nhánh con", exact: true });
  // Cây tự căn sau khi tải. Nếu thẻ trượt khỏi con trỏ, rê lại tới khi nút sẵn sàng rồi bấm một lần.
  await expect(async () => {
    await parent.hover();
    await collapse.click({ trial: true, timeout: 1000 });
  }).toPass({ timeout: 15000 });
  await collapse.click();
  await expect(child).toHaveCount(0);
  await expect(card(page, accounts.member.name)).toBeVisible();
  await parent.locator(".fte-branchBadge").filter({ hasText: "+" }).click();
  await expect(child).toBeVisible();
});

test("Mai mở bảng thông tin của Quản, xem cách gọi anh rồi đóng bảng", async ({ page }) => {
  await card(page, accounts.manager.name).locator(".fte-cardName").click();
  const panel = page.getByRole("dialog", { name: accounts.manager.name, exact: true });
  await expect(panel).toBeVisible();
  const relation = panel.locator(".fte-personFact.is-kinship");
  await expect(relation).toContainText("Bạn gọi người này là:");
  await expect(relation.locator("strong")).toHaveText(/anh/i);
  await panel.getByRole("button", { name: "Đóng panel" }).click();
  await expect(panel).toHaveCount(0);
});
