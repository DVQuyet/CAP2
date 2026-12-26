import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { loginAs } from "./helpers.mjs";

const memoriesPath = "/api/member/memories";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

async function openAlbum(page, role) {
  await loginAs(page, role);
  const loading = page.waitForResponse((res) =>
    new URL(res.url()).pathname === memoriesPath && res.request().method() === "GET");
  await page.goto(role === "manager" ? "/manager/time-capsule" : "/user/time-capsule");
  const response = await loading;
  expect(response.ok()).toBe(true);
  await expect(page.locator(".memory-list-section .memory-card, .memory-list-section .state-title").first()).toBeVisible();
  return (await response.json()).memories;
}

async function attachPhoto(page, form, title) {
  // Xóa bài không xóa media_files. Lưu chính PNG vào media_url để không bỏ lại tệp mồ côi.
  await page.route("**/api/upload", (route) => {
    const body = route.request().postDataBuffer();
    if (!body?.includes(png)) return route.abort();
    return route.fulfill({ json: { success: true, url: `data:image/png;base64,${png.toString("base64")}` } });
  });
  await form.locator('input[type="file"]').setInputFiles({ name: `${title}.png`, mimeType: "image/png", buffer: png });
  await expect(form.getByRole("img", { name: "Xem trước" })).toBeVisible();
  await expect(form.locator(".memory-preview-footer")).toContainText(`${title}.png`);
}

async function checkOtherAccount(browser, baseURL, title) {
  const context = await browser.newContext({ baseURL, locale: "vi-VN" });
  try {
    const reader = await context.newPage();
    const memories = await openAlbum(reader, "member");
    expect(memories.map((memory) => memory.title)).not.toContain(title);
    await expect(reader.locator(".memory-list-section").getByText(title, { exact: true })).toHaveCount(0);
  } finally {
    await context.close();
  }
}

test("không gửi được kỉ niệm riêng tư khi chưa có nội dung hay tệp", async ({ page }) => {
  await openAlbum(page, "member");
  const form = page.locator(".memory-form");
  await form.getByRole("button", { name: "Chỉ mình tôi" }).click();
  await form.getByRole("button", { name: "Gửi kỉ niệm" }).click();
  await expect(page.locator(".time-capsule-alert.is-error")).toHaveText("Vui lòng nhập nội dung hoặc tải ảnh/video/ghi âm.");
});

test("ảnh riêng tư đã duyệt chỉ hiện với tác giả, tác giả xóa được bài", async ({ page, browser, baseURL }) => {
  // Trưởng họ được duyệt ngay. Nếu dùng bài chờ duyệt, thành viên khác cũng không thấy bài công khai.
  await openAlbum(page, "manager");
  const title = `E2E-D3-${randomUUID()}`;
  const form = page.locator(".memory-form");
  await form.getByLabel("Tiêu đề", { exact: true }).fill(title);
  const personal = form.getByRole("button", { name: "Chỉ mình tôi" });
  await personal.click();
  await expect(personal).toHaveAttribute("aria-pressed", "true");
  await attachPhoto(page, form, title);
  const created = page.waitForResponse((res) =>
    res.url().endsWith(memoriesPath) && res.request().method() === "POST" && res.request().postDataJSON().title === title);
  await form.getByRole("button", { name: "Gửi kỉ niệm" }).click();
  const response = await created;
  const result = await response.json();
  expect(Number(result.memory_id)).toBeGreaterThan(0);
  const url = `${response.url()}/${result.memory_id}`;
  let deleted = false;
  try {
    expect(result.status).toBe("approved");
    const card = page.locator(".memory-card").filter({ has: page.getByRole("heading", { name: title }) });
    await expect(card.locator(".memory-access-meta")).toContainText("Chỉ mình tôi");
    const image = card.getByRole("img", { name: title, exact: true });
    await image.scrollIntoViewIfNeeded();
    await expect(image).toHaveJSProperty("naturalWidth", 1);
    await checkOtherAccount(browser, baseURL, title);
    await card.getByRole("button", { name: "Xóa", exact: true }).click();
    const removed = page.waitForResponse((res) => res.url() === url && res.request().method() === "DELETE");
    await page.getByRole("alertdialog").getByRole("button", { name: "Đồng ý" }).click();
    deleted = (await removed).ok();
    expect(deleted).toBe(true);
    await expect(card).toHaveCount(0);
  } finally {
    if (!deleted) {
      const authorization = await response.request().headerValue("authorization");
      const cleanup = await page.request.delete(url, { headers: { authorization } });
      expect([200, 404]).toContain(cleanup.status());
    }
  }
});
