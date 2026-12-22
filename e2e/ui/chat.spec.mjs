// Luồng tương tác của khung Trợ lý AI trên trang xem thử (dữ liệu giả, không cần Backend):
// mất mạng -> báo lỗi rõ -> có mạng lại -> "Thử lại" không nhân đôi câu hỏi; cuộn lên đọc tin cũ -> nút "Xuống tin mới".
import { test, expect } from "@playwright/test";

const QUESTION = "Ông Khải sinh năm nào?";

async function openChat(page, state) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`/dev/chat-preview.html?state=${state}`);
  const chat = page.getByRole("dialog", { name: /trợ lý/i });
  await expect(chat).toBeVisible();
  await expect(chat.locator(".ai-chat-input textarea")).toBeEnabled();
  return { chat, errors };
}

// Câu trả lời về chậm để kịp cuộn lên trong lúc chờ (trang xem thử gọi window.fetch lúc gửi).
async function delayAnswers(page, ms) {
  await page.evaluate((delay) => {
    const original = window.fetch;
    window.fetch = (input, init) => {
      const url = typeof input === "string" ? input : input?.url || "";
      if (!url.includes("/api/chatbot/ask")) return original(input, init);
      return new Promise((resolve) => setTimeout(resolve, delay)).then(() => original(input, init));
    };
  }, ms);
}

test("mất mạng: báo ngoại tuyến, có mạng lại bấm Thử lại thì có câu trả lời, không nhân đôi câu hỏi", async ({ page, context }) => {
  const { chat, errors } = await openChat(page, "answer");
  const input = chat.locator(".ai-chat-input textarea");

  await context.setOffline(true);
  const banner = chat.locator(".ai-notice.is-offline");
  await expect(banner).toBeVisible();
  await expect(banner).toHaveAttribute("role", "alert");
  await expect(input).toHaveAttribute("placeholder", /ngoại tuyến|mất kết nối|kết nối/i);

  await input.fill(QUESTION);
  await input.press("Enter");
  const errorBubble = chat.locator(".ai-error-head").filter({ hasText: "Mất kết nối mạng" });
  await expect(errorBubble).toBeVisible();
  // Băng báo ngoại tuyến cũng có nút Thử lại khi có câu hỏi hỏng.
  await expect(banner.getByRole("button", { name: "Thử lại" })).toBeVisible();

  await context.setOffline(false);
  await expect(banner).toHaveCount(0);
  const retry = chat.locator(".ai-retry-btn").filter({ hasText: "Thử lại" });
  await expect(retry).toBeVisible();
  const box = await retry.boundingBox();
  expect(box.height, "nút Thử lại đủ cao để bấm trên điện thoại").toBeGreaterThanOrEqual(36);
  await retry.click();

  await expect(errorBubble).toHaveCount(0);
  await expect(chat.locator(".ai-retry-btn")).toHaveCount(0);
  await expect(chat.getByText("cha của cha bạn").last()).toBeVisible();
  await expect(chat.getByText(QUESTION, { exact: true })).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("đang đọc tin cũ thì không bị kéo xuống; nút Xuống tin mới báo số tin và đưa về cuối", async ({ page }) => {
  const { chat, errors } = await openChat(page, "long");
  const list = chat.locator(".ai-chat-messages");
  await expect.poll(() => list.evaluate((node) => node.scrollHeight > node.clientHeight + 200)).toBe(true);
  await delayAnswers(page, 1500);

  const input = chat.locator(".ai-chat-input textarea");
  await input.fill(QUESTION);
  await input.press("Enter");
  await expect(chat.locator(".ai-typing")).toBeVisible();

  // Người dùng cuộn lên đầu trong lúc trợ lý đang trả lời.
  await list.evaluate((node) => { node.scrollTop = 0; node.dispatchEvent(new Event("scroll")); });
  const jump = chat.locator(".ai-scroll-latest");
  await expect(jump).toBeVisible();
  await expect(jump).toContainText("Xuống tin mới");
  await expect(jump.locator(".ai-scroll-latest-badge")).toHaveText("1");
  await expect(jump, "trình đọc màn hình nghe được số tin chưa đọc").toHaveAccessibleName("Xuống tin mới, 1 tin chưa đọc");
  expect(await list.evaluate((node) => node.scrollTop), "không tự kéo xuống khi đang đọc tin cũ").toBeLessThan(80);

  await jump.click();
  await expect(jump).toHaveCount(0);
  await expect.poll(() => list.evaluate((node) => node.scrollHeight - node.scrollTop - node.clientHeight)).toBeLessThan(80);
  expect(errors).toEqual([]);
});

test("Esc đóng khung chat và trả focus về nút mở", async ({ page }) => {
  const { chat } = await openChat(page, "answer");
  await chat.locator(".ai-chat-input textarea").focus();
  await page.keyboard.press("Escape");
  await expect(chat).toHaveCount(0);
  await expect(page.locator(".ai-chat-btn")).toBeFocused();
});
