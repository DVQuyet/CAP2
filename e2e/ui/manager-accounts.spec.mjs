import { expect, test } from "@playwright/test";

const members = [
  { account_id: 11, role_id: 3, display_name: "Bác Ba", surname: "Đặng", first_name: "Đỗ" },
  { account_id: 12, role_id: 3, display_name: "Cô Tư", first_name: "Lan" },
];

test.beforeEach(async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    localStorage.setItem("auth_token", "fixture");
    localStorage.setItem("auth_user", JSON.stringify({ id: 9, role_name: "manager", role_id: 2 }));
    localStorage.setItem("app_language", "vi");
  });
  await page.routeWebSocket("**/*", () => {});
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/manager/members") return route.fulfill({ json: members });
    if (url.pathname.startsWith("/api/")) return route.fulfill({ json: {} });
    return url.origin === baseURL ? route.continue() : route.abort();
  });
  await page.goto("/manager/account");
  await expect(page.locator(".member-pro-row button")).toHaveCount(2, { timeout: 30000 });
});

test("đóng khi đang tải, phản hồi cũ không ghi đè bản nháp của người khác", async ({ page }) => {
  const first = Promise.withResolvers();
  await page.route("**/api/manager/members/11", (route) => first.resolve(route));
  await page.route("**/api/manager/members/12", (route) => route.fulfill({ json: { member: members[1] } }));
  const edit = page.locator(".member-pro-row button");
  await edit.first().click();
  const pending = await first.promise;
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator("[name=first_name]:enabled")).toHaveCount(0);
  await dialog.locator(".mgr-modalClose").click();
  await edit.last().click();
  const name = dialog.locator("[name=first_name]");
  await expect(name).toHaveValue("Lan");
  await name.fill("Mai");
  const done = page.waitForEvent("requestfinished", (request) => request.url().endsWith("/members/11"));
  await pending.fulfill({ json: { member: members[0] } });
  await done;
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect(name).toHaveValue("Mai");
});

for (const editing of [false, true]) {
  test((editing ? "Sửa" : "Thêm") + " giữ bản nháp khi lưu lỗi và cho thử lại", async ({ page }) => {
    const submitted = [];
    await page.route(editing ? "**/api/manager/members/11" : "**/api/manager/members", (route) => {
      if (route.request().method() === "GET") return route.fulfill({ json: editing ? { member: members[0] } : members });
      submitted.push(route.request().postDataJSON());
      return submitted.length === 1
        ? route.fulfill({ status: 400, json: { message: "Dữ liệu chưa hợp lệ" } })
        : route.fulfill({ json: {} });
    });
    await page.locator(".member-pro-filter-grid input").fill("dang   do");
    await expect(page.locator(".member-pro-row button")).toHaveCount(1);
    await page.locator(editing ? ".member-pro-row button" : ".member-pro-btn-gold").click();
    const dialog = page.getByRole("dialog");
    const name = dialog.locator("[name=first_name]");
    if (editing) await expect(name).toHaveValue("Đỗ");
    await name.fill("Quyên".normalize("NFD"));
    const save = dialog.locator("[type=submit]");
    await save.click();
    await expect(dialog.getByRole("alert")).toBeInViewport();
    await expect(name).toHaveValue("Quyên");
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await save.click();
    await expect(dialog).toHaveCount(0);
    expect(submitted.map(data => data.first_name)).toEqual(["Quyên", "Quyên"]);
  });
}
