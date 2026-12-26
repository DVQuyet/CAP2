import test from "node:test";
import assert from "node:assert/strict";

import {
  countUnreadAssistantMessages,
  getLatestAssistantAnnouncement,
  isNearBottom,
  isNetworkError,
  mergeLoadedHistory,
  normalizeSuggestions,
  prepareMessagesForRetry,
} from "../src/features/ai-chat/model/chatUx.js";

test("isNearBottom phân biệt đang ở cuối hay đang cuộn đọc tin cũ", () => {
  assert.equal(isNearBottom({ scrollTop: 500, scrollHeight: 1000, clientHeight: 450 }), true);
  assert.equal(isNearBottom({ scrollTop: 300, scrollHeight: 1000, clientHeight: 450 }), false);
  assert.equal(isNearBottom({ scrollTop: 478, scrollHeight: 1000, clientHeight: 450 }, 72), true);
  assert.equal(isNearBottom({ scrollTop: 477, scrollHeight: 1000, clientHeight: 450 }, 72), false);
});

test("lịch sử tải xong sau khi đã gửi câu mới thì không xóa câu đó, không lặp tin máy chủ đã trả kèm", () => {
  const since = "2026-12-26T03:00:00.000Z";
  const history = [{ id: 1, role: "user", content: "câu cũ" }, { id: 2, role: "assistant", content: "trả lời cũ" }];
  const asked = { id: "user-1", role: "user", content: "Bố tôi là ai", created_at: "2026-12-26T03:00:01.000Z" };
  const stale = { id: "user-0", role: "user", content: "hỏi ở dòng họ trước", created_at: "2026-12-26T02:59:00.000Z" };
  assert.deepEqual(mergeLoadedHistory(history, [stale, asked], since), [...history, asked]);
  const saved = [...history, { id: 3, role: "user", content: "Bố tôi là ai" }];
  assert.deepEqual(mergeLoadedHistory(saved, [asked], since), saved);
  assert.deepEqual(mergeLoadedHistory(history, [], since), history);
});

test("isNetworkError nhận diện mất mạng và lỗi fetch", () => {
  assert.equal(isNetworkError(null, false), true);
  assert.equal(isNetworkError(new TypeError("Failed to fetch"), true), true);
  assert.equal(isNetworkError({ status: 0 }, true), true);
  assert.equal(isNetworkError({ status: 500, message: "Server error" }, true), false);
});

test("prepareMessagesForRetry bỏ bong bóng lỗi cũ và không lặp câu hỏi người dùng", () => {
  const list = [
    { id: "u1", role: "user", content: "Ông nội tôi là ai?" },
    { id: "e1", role: "assistant", content: "Lỗi", retryText: "Ông nội tôi là ai?" },
  ];
  const prepared = prepareMessagesForRetry(list, "e1", "Ông nội tôi là ai?");
  assert.deepEqual(prepared.messages.map((m) => m.id), ["u1"]);
  assert.equal(prepared.appendUserMessage, false);

  const different = prepareMessagesForRetry(list, "e1", "Câu hỏi khác");
  assert.equal(different.appendUserMessage, true);
});

test("countUnreadAssistantMessages và getLatestAssistantAnnouncement", () => {
  const messages = [
    { role: "user", content: "Hỏi 1" },
    { role: "assistant", content: "Đáp 1" },
    { role: "user", content: "Hỏi 2" },
    { role: "assistant", content: "Đáp 2" },
  ];
  assert.equal(countUnreadAssistantMessages(messages, 2), 1);
  assert.equal(countUnreadAssistantMessages(messages, 0), 2);
  assert.equal(getLatestAssistantAnnouncement(messages), "Đáp 2");
  assert.equal(getLatestAssistantAnnouncement([{ role: "user", content: "Hỏi" }]), "");
  assert.equal(normalizeSuggestions(["  A  ", ""])[0].text, "A");
});
