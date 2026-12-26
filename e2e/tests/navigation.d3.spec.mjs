import { test, expect } from "@playwright/test";
import { getTokenExpiry } from "../../Frontend/src/shared/utils/sessionExpiry.js";
import { loginAs, trackPageErrors, expectPageHealthy } from "./helpers.mjs";

for (const path of ["/manager/account", "/dashboard/members"]) {
  test(`thành viên vào ${path} được chuyển về cây của mình`, async ({ page }) => {
    const errors = trackPageErrors(page);
    await loginAs(page, "member");
    await page.goto(path);
    // ProtectedRoute đưa về /, PublicLayout chuyển tiếp theo vai trò.
    await expect(page).toHaveURL("/user/family-tree");
    await expect(page.locator(".fte-cardName", { hasText: "Trần Văn Tổ" }).first()).toBeVisible();
    await expectPageHealthy(page, errors);
  });
}

for (const path of ["/user/calendar", "/user/dashboard", "/manager/dashboard", "/dashboard"]) {
  test(`khách vào ${path} được chuyển thẳng đến đăng nhập`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL("/login");
    await expect(page.locator('input[name="email"]')).toBeVisible();
  });
}

test("phiên hết hạn về đăng nhập và giữ đường dẫn tới lịch", async ({ page }) => {
  await loginAs(page, "member");
  // Chỉ đổi giờ trong trình duyệt, dùng thời điểm hết hạn của chính phiên vừa đăng nhập.
  const expiry = getTokenExpiry(await page.evaluate(() => localStorage.getItem("auth_token")));
  expect(expiry).toBeGreaterThan(0);
  // Rời dashboard trước khi đổi giờ để trang cũ không xử lý hết phiên thay cho lịch.
  await page.goto("about:blank");
  await page.clock.setFixedTime(new Date((expiry + 1) * 1000));
  await page.goto("/user/calendar");
  await expect(page).toHaveURL("/login?redirect=%2Fuser%2Fcalendar");
  await expect(page.locator('input[name="email"]')).toBeVisible();
});
