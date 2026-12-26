import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { getLunarInfoFromSolar } from "../../Frontend/src/shared/utils/lunarCalendar.js";
import { loginAs } from "./helpers.mjs";

const eventsPath = "/api/calendar/events";

test.beforeEach(async ({ page }) => {
  await loginAs(page, "member");
  const loaded = page.waitForResponse((res) =>
    new URL(res.url()).pathname === eventsPath && res.request().method() === "GET");
  await page.goto("/user/calendar");
  expect((await loaded).ok()).toBe(true);
  await expect(page.locator(".vn-day-cell.is-today")).toBeVisible();
});

test("chuyển sang tháng kế tiếp, quay lại rồi chọn hôm nay", async ({ page }) => {
  const toolbar = page.locator(".vn-toolbar-left");
  const heading = toolbar.getByRole("heading");
  const original = await heading.innerText();
  const controls = page.locator(".vn-date-controls");
  const month = controls.locator("select").nth(1);
  const year = controls.locator("select").nth(2);
  const next = new Date(Number(await year.inputValue()), Number(await month.inputValue()) + 1, 1);
  await toolbar.getByRole("button", { name: "Tiếp tục" }).click();
  await expect(heading).not.toHaveText(original);
  await expect(month).toHaveValue(String(next.getMonth()));
  await expect(year).toHaveValue(String(next.getFullYear()));
  await toolbar.getByRole("button", { name: "Quay lại" }).click();
  await expect(heading).toHaveText(original);
  await page.locator(".vn-today-btn").click();
  await expect(page.locator(".vn-day-cell.is-selected")).toHaveAttribute("aria-current", "date");
});

test("chọn ngày khác trong tháng cập nhật ngày âm ở ô lịch và bảng chi tiết", async ({ page }) => {
  const cell = page.locator(".vn-day-cell:not(.is-muted):not(.is-today)").first();
  const day = await cell.locator(".solar-day").innerText();
  await cell.click();
  await expect(cell).toHaveClass(/is-selected/);
  const date = await page.locator(".vn-selected-card h2").innerText();
  const [dd, mm, yyyy] = date.split("/");
  expect(Number(dd)).toBe(Number(day));
  const lunar = getLunarInfoFromSolar(`${yyyy}-${mm}-${dd}`);
  const short = `${lunar.day}/${lunar.month}`;
  await expect(cell.locator(".lunar-day")).toHaveText(lunar.day === 1 ? short : String(lunar.day));
  await expect(page.locator(".vn-selected-card p")).toContainText(`âm lịch ${short}/${lunar.year}`);
});

test("thành viên tạo lịch cá nhân rồi xóa đúng lịch vừa tạo", async ({ page }) => {
  const title = `E2E-D3-${randomUUID()}`;
  // Chọn năm sau để lịch chưa tới hạn nhắc ngay lúc tạo (remindOnCreate).
  const year = page.locator(".vn-date-controls select").nth(2);
  const nextYear = String(Number(await year.inputValue()) + 1);
  await year.selectOption(nextYear);
  await expect(page.locator(".vn-selected-card h2")).toContainText(nextYear);
  await page.locator(".vn-agenda-header").getByRole("button").click(); // nút "Thêm lịch" (tên có kèm chữ của biểu tượng)
  const form = page.locator(".vn-event-form");
  await form.getByPlaceholder("Tên ngày lễ / sự kiện quan trọng").fill(title);
  const created = page.waitForResponse((res) =>
    res.url().endsWith(eventsPath) && res.request().method() === "POST" && res.request().postDataJSON().title === title);
  await form.getByRole("button", { name: "Lưu lịch" }).click();
  const response = await created;
  const { event } = await response.json();
  expect(event.title).toBe(title);
  const url = `${response.url()}/${event.id}`;
  let deleted = false;
  try {
    expect(response.status()).toBe(201);
    expect(event.visibility).toBe("personal");
    const item = page.locator(".vn-event-item").filter({ has: page.getByText(title, { exact: true }) });
    await expect(item.locator(".vn-scope-badge")).toHaveText("Cá nhân");
    await item.getByRole("button", { name: "Xóa", exact: true }).click();
    const removed = page.waitForResponse((res) => res.url() === url && res.request().method() === "DELETE");
    await page.getByRole("alertdialog").getByRole("button", { name: "Đồng ý" }).click();
    deleted = (await removed).ok();
    expect(deleted).toBe(true);
    await expect(item).toHaveCount(0);
    await expect(page.locator(".vn-calendar-status:not(.is-loading)")).toHaveText("Đã xóa lịch.");
  } finally {
    if (!deleted) {
      const authorization = await response.request().headerValue("authorization");
      const cleanup = await page.request.delete(url, { headers: { authorization } });
      expect([200, 404]).toContain(cleanup.status());
    }
  }
});
