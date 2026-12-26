import { test, expect } from "@playwright/test";
import { loginAs, trackPageErrors, expectPageHealthy } from "./helpers.mjs";

test("thành viên mở được quỹ họ và sổ thu chi", async ({ page }) => {
  const errors = trackPageErrors(page);
  await loginAs(page, "member");
  const ledger = page.waitForResponse((res) => res.url().endsWith("/api/member/fund/transactions"));
  await page.goto("/user/fund");
  expect((await ledger).ok()).toBe(true);
  for (const name of ["Quỹ Dòng Họ", "Nghĩa Vụ Đóng Góp", "Minh Bạch Thu Chi"]) {
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  }
  await expectPageHealthy(page, errors);
});

test("báo nộp tiền mặt thiếu số tiền thì không gửi được", async ({ page }) => {
  await loginAs(page, "member");
  // Seed không có đợt thu. Dùng mẫu trong e2e/scan/tuong-tac/member/do.mjs, chỉ ở trình duyệt.
  const campaign = {
    id: 1, name: "E2E-D3-Quỹ thử", year: 2027, status: "open", deadline: "2027-01-31",
    amount_per_member: 100000, spent_amount: 0, balance: 0,
    bank_name: "NH", bank_account: "012", bank_owner: "A",
  };
  await page.route("**/api/member/fund/campaigns", (route) => route.fulfill({ json: { campaigns: [campaign] } }));
  await page.route("**/api/member/fund/campaigns/1", (route) => route.fulfill({ json: { campaign } }));
  const reports = [];
  await page.route("**/api/member/fund/report-payment", (route) => {
    reports.push(route.request().method());
    return route.abort();
  });
  await page.goto("/user/fund");
  await page.getByRole("button", { name: "Đóng Quỹ Ngay" }).click();
  const modal = page.locator(".fund-modal-v2");
  await expect(modal.getByRole("heading", { name: "Báo cáo đóng góp" })).toBeVisible();
  const submit = modal.getByRole("button", { name: "Gửi Báo Cáo" });
  await expect(submit).toBeDisabled();
  await modal.locator("label", { hasText: "Tiền mặt" }).click();
  await expect(submit).toBeEnabled();
  const amount = modal.getByRole("spinbutton", { name: "Số tiền đóng" });
  await expect(amount).toHaveValue(String(campaign.amount_per_member));
  await amount.clear();
  await submit.click();
  await expect(amount).toBeFocused();
  expect(await amount.evaluate((field) => field.validity.valueMissing)).toBe(true);
  expect(reports).toEqual([]);
});
