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

// Cần xác nhận đích đến mong muốn. ProtectedRoute hiện đưa khách về /, chỉ phiên hết hạn mới về /login.
test.fixme("khách vào trang trong được chuyển thẳng đến đăng nhập", async ({ page }) => {
  await page.goto("/user/calendar");
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await expect(page.locator('input[name="email"]')).toBeVisible();
});

// Còn mở: trên CI (Linux, MySQL; vẫn là vite dev, không phải bản build) bài này về "/" cả hai lượt chạy (run 51963808362).
// Ở máy 26/12 đêm: xanh trên bản dev và cả bản build (E2E_FRONTEND=build), chưa tái hiện được. Xem docs/VIEC_CHUA_LAM.md.
test.fixme("phiên hết hạn về đăng nhập và giữ đường dẫn tới lịch", async ({ page }) => {
  await loginAs(page, "member");
  // Chỉ đổi giờ trong trình duyệt, dùng thời điểm hết hạn của chính phiên vừa đăng nhập.
  const expiry = getTokenExpiry(await page.evaluate(() => localStorage.getItem("auth_token")));
  expect(expiry).toBeGreaterThan(0);
  await page.clock.setFixedTime(new Date((expiry + 1) * 1000));
  await page.goto("/user/calendar");
  await expect(page).toHaveURL("/login?redirect=%2Fuser%2Fcalendar");
  await expect(page.locator('input[name="email"]')).toBeVisible();
});
