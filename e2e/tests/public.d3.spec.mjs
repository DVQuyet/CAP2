import { test, expect } from "@playwright/test";
import { accounts, trackPageErrors, expectPageHealthy } from "./helpers.mjs";

test("trang chủ có tiêu đề và mở được form đăng nhập", async ({ page }) => {
  const errors = trackPageErrors(page);
  await page.goto("/");
  await expect(page.locator("h1.hero-title")).toBeVisible();
  const menu = page.locator("#site-menu");
  await expect(menu.getByRole("link", { name: "Tính năng" })).toHaveAttribute("href", "/tinh-nang");
  await menu.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page.locator('.auth-login-form input[name="email"]')).toBeEditable();
  await expectPageHealthy(page, errors);
});

test("đăng ký chặn họ để trống và email sai định dạng", async ({ page }) => {
  await page.route("**/api/auth/register", (route) => route.abort());
  await page.goto("/register");
  const surname = page.locator('input[name="surname"]');
  await page.getByRole("button", { name: "Đăng ký tài khoản" }).click();
  await expect(surname).toBeFocused();
  expect(await surname.evaluate((field) => field.validity.valueMissing)).toBe(true);

  const email = page.locator('input[name="email"]');
  await email.fill("E2E-D3-email");
  expect(await email.evaluate((field) => field.reportValidity())).toBe(false);
  expect(await email.evaluate((field) => field.validity.typeMismatch)).toBe(true);
  await email.fill(accounts.member.email);
  expect(await email.evaluate((field) => field.validity.valid)).toBe(true);
  await expect(page).toHaveURL("/register");
});

test("quên mật khẩu hiển thị cùng thông báo cho hai địa chỉ khi API trả lời chung", async ({ page }) => {
  // GENERIC_FORGOT_MSG trong auth.controller.js. Chặn trước khi gửi để không phát mã thật.
  const message = "Nếu email đã đăng ký, bạn sẽ nhận mã xác nhận trong vài phút.";
  const requests = [];
  await page.route("**/api/auth/forgot-password", (route) => {
    requests.push(route.request().postDataJSON().email);
    return route.fulfill({ json: { success: true, message } });
  });
  const emails = [accounts.member.email, "E2E-D3-unknown@example.test"];
  const screens = [];
  for (const email of emails) {
    await page.goto("/forgot");
    await page.locator('input[type="email"]').fill(email);
    await page.getByRole("button", { name: "Gửi mã qua email" }).click();
    await expect(page.getByText(message, { exact: true })).toBeVisible();
    await expect(page.getByPlaceholder("Mã 6 số")).toBeEditable();
    screens.push(await page.locator(".login-box").innerText());
  }
  expect(requests).toEqual(emails);
  expect(screens[0]).toBe(screens[1]);
});
