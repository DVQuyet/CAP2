import { test, expect } from "@playwright/test";

// TreePreview sinh cùng cây ở mỗi lần tải. Người 4 thuộc cặp giữa đời hai,
// còn đủ hai nhánh bên để cây rộng hơn khung cả sau khi gập.
async function largeTree(page, baseURL) {
  const origin = new URL(baseURL).origin;
  await page.route((url) => url.origin !== origin, (route) => route.abort());
  await page.goto("/dev/tree-preview.html?n=1500&self=4&profile=1&readonly=1");
  const person = page.locator('.fte-coupleHalf[data-person-id="4"]');
  const couple = page.locator(".fte-coupleCard").filter({ has: person });
  const viewport = page.locator(".fte-viewport");
  await expect(person).toBeInViewport();
  const frame = await viewport.boundingBox();
  // Gốc của phép biến đổi nằm bên trong viền khung.
  const center = await viewport.evaluate((node, box) => ({
    x: box.x + node.clientLeft + box.width / 2, y: box.y + node.clientTop + box.height / 2,
  }), frame);
  const offset = () => couple.evaluate((node, x) => {
    const rect = node.getBoundingClientRect();
    return Math.abs(rect.left + rect.width / 2 - x);
  }, center.x);
  await expect.poll(offset).toBeLessThan(2);
  return { person, couple, center, offset };
}

const transform = (page) => page.locator(".fte-transformContent").evaluate((node) => {
  const { a, e, f } = new DOMMatrix(getComputedStyle(node).transform);
  return { scale: a, x: e, y: f };
});

// Ghi số đo để so sánh trên cùng máy. Không đặt ngưỡng thời gian phụ thuộc tải CI.
async function measure(page, action, interact) {
  await page.evaluate((type) => {
    window.treeSample = new Promise((resolve) => {
      window.addEventListener(type, () => {
        window.__commits.length = 0;
        const start = performance.now();
        requestAnimationFrame(() => requestAnimationFrame(() => {
          resolve({ ms: performance.now() - start, commits: [...window.__commits] });
        }));
      }, { once: true, capture: true });
    });
  }, action === "wheel" ? "wheel" : "click");
  await interact();
  const sample = await page.evaluate(() => window.treeSample);
  await test.info().attach(action, { body: JSON.stringify(sample), contentType: "application/json" });
}

test("cây 1.500 người giữ tâm khi gập, mở, cuộn và tải lại", async ({ page, baseURL }, info) => {
  test.skip(info.project.name !== "may-tinh", "Dùng chuột và canh giữa theo chiều ngang trên máy tính");
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const { person, couple, center, offset } = await largeTree(page, baseURL);
  const initial = await transform(page);
  const original = await couple.boundingBox();
  const badge = person.locator(".fte-branchBadge");
  for (let i = 0; i < 2; i++) {
    await person.hover();
    await measure(page, "collapse", () => person.getByRole("button", { name: "Thu gọn tất cả đời con cháu" }).press("Enter"));
    await expect(badge).toHaveAttribute("aria-expanded", "false");
    await expect.poll(async () => (await transform(page)).x).not.toBe(initial.x);
    await expect.poll(offset).toBeLessThan(2);
    await person.hover();
    await measure(page, "expand", () => person.getByRole("button", { name: "Mở tất cả đời con cháu" }).press("Enter"));
    await expect(badge).toHaveCount(0);
    await expect.poll(() => transform(page)).toEqual(initial);
    await expect(couple).toBeInViewport();
    expect(await couple.boundingBox()).toEqual(original);
  }

  await page.mouse.move(center.x, center.y);
  await measure(page, "wheel", () => page.mouse.wheel(0, -4));
  await expect.poll(async () => (await transform(page)).scale).toBeGreaterThan(initial.scale);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("cap2.tree.view.1.2500"))).toBeTruthy();
  const zoomed = await transform(page);
  await expect.poll(offset).toBeLessThan(2);
  await page.reload();
  await expect(person).toBeInViewport();
  await expect.poll(() => transform(page)).toEqual(zoomed);
  await expect.poll(offset).toBeLessThan(2);
  expect(errors).toEqual([]);
});
