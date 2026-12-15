import test from "node:test";
import assert from "node:assert/strict";

import {
  buildContextualSuggestions,
  countUnreadAssistantMessages,
  getLatestAssistantAnnouncement,
  isNearBottom,
  isNetworkError,
  normalizeSuggestions,
  prepareMessagesForRetry,
} from "../src/features/ai-chat/model/chatUx.js";

test("isNearBottom phân biệt đang ở cuối hay đang cuộn đọc tin cũ", () => {
  assert.equal(isNearBottom({ scrollTop: 500, scrollHeight: 1000, clientHeight: 450 }), true);
  assert.equal(isNearBottom({ scrollTop: 300, scrollHeight: 1000, clientHeight: 450 }), false);
  assert.equal(isNearBottom({ scrollTop: 478, scrollHeight: 1000, clientHeight: 450 }, 72), true);
  assert.equal(isNearBottom({ scrollTop: 477, scrollHeight: 1000, clientHeight: 450 }, 72), false);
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

test("buildContextualSuggestions ưu tiên API, loại câu vừa hỏi, sinh gợi ý theo người đang nói tới khi API trống", () => {
  const t = (key, vars) => (vars?.name ? `${key}:${vars.name}` : key);
  const fromApi = buildContextualSuggestions({
    apiSuggestions: ["Ông nội tôi là ai?", { id: "s2", text: "Cha của ông Khải là ai?", hint: "đời 2" }],
    messages: [{ role: "user", content: "Ông nội tôi là ai?" }],
    ready: true,
    t,
  });
  assert.deepEqual(fromApi.map((s) => s.text), ["Cha của ông Khải là ai?"]);

  const contextual = buildContextualSuggestions({
    apiSuggestions: [],
    messages: [
      { role: "user", content: "Ông Khải là gì của tôi?" },
      { role: "assistant", content: "Ông nội", metadata: { targetPerson: { name: "Nguyễn Văn Khải" } } },
    ],
    ready: true,
    t,
  });
  assert.deepEqual(contextual.map((s) => s.text), [
    "aiChat.suggestPersonBirth:Nguyễn Văn Khải",
    "aiChat.suggestPersonChildren:Nguyễn Văn Khải",
    "aiChat.suggestPersonParents:Nguyễn Văn Khải",
  ]);

  assert.deepEqual(buildContextualSuggestions({ apiSuggestions: [], messages: [], ready: true, t }), []);
  assert.deepEqual(buildContextualSuggestions({ apiSuggestions: ["A"], messages: [], ready: true, needsPersonSelection: true, t }), []);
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
