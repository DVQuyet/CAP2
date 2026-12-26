// Ô "Trợ lý AI" ở trang chính mở trợ lý nổi qua sự kiện: phát – nghe – hủy, câu gợi ý, và gửi câu kèm theo đúng một lần.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mount } from "./helpers.reactHarness.js";
import {
  ASSISTANT_OPEN_EVENT, MAX_ASSISTANT_QUESTION_LENGTH, normalizeAssistantQuestion, requestAssistantOpen, subscribeAssistantOpen,
} from "../src/shared/utils/assistantLauncher.js";
import { ASSISTANT_PROMPT_KEYS, buildAssistantPrompts } from "../src/features/member/model/assistantPrompts.js";

const { default: usePendingQuestion } = await import("../src/features/ai-chat/hooks/usePendingQuestion.js");
const locale = (lng) => JSON.parse(readFileSync(new URL(`../src/i18n/locales/${lng}.json`, import.meta.url), "utf8"));

test("chuẩn hóa câu hỏi: bỏ khoảng trắng, NFC, cắt độ dài, không phải chuỗi thì rỗng", () => {
  assert.equal(normalizeAssistantQuestion("  Cha mẹ của tôi là ai?  "), "Cha mẹ của tôi là ai?");
  assert.equal(normalizeAssistantQuestion("me\u0323"), "mẹ");
  assert.equal(normalizeAssistantQuestion("a".repeat(900)).length, MAX_ASSISTANT_QUESTION_LENGTH);
  for (const value of [null, undefined, 12, {}, ["a"]]) assert.equal(normalizeAssistantQuestion(value), "");
});

test("phát và nghe yêu cầu mở trợ lý; hủy đăng ký thì không nhận nữa", () => {
  const target = new EventTarget();
  const got = [];
  const stop = subscribeAssistantOpen((question) => got.push(question), target);
  assert.equal(requestAssistantOpen("  Gia phả có bao nhiêu người? ", target), true);
  assert.equal(requestAssistantOpen(undefined, target), true);
  target.dispatchEvent(new Event(ASSISTANT_OPEN_EVENT)); // sự kiện không có detail vẫn chỉ là "mở"
  assert.deepEqual(got, ["Gia phả có bao nhiêu người?", "", ""]);
  stop();
  requestAssistantOpen("Sau khi hủy", target);
  assert.equal(got.length, 3);
});

test("không có window (máy chủ, test): không ném lỗi", () => {
  assert.equal(requestAssistantOpen("x", null), false);
  assert.doesNotThrow(() => subscribeAssistantOpen(() => {}, null)());
});

test("câu gợi ý: hiện theo ngôn ngữ đang dùng, gửi đi bằng tiếng Việt; key có đủ ở vi và en", () => {
  const vi = locale("vi");
  const en = locale("en");
  const t = (key, options) => (options?.lng === "vi" ? vi : en).aiChat[key.replace("aiChat.", "")];
  const prompts = buildAssistantPrompts(t);
  assert.deepEqual(prompts.map((prompt) => prompt.id), ASSISTANT_PROMPT_KEYS);
  for (const prompt of prompts) {
    assert.equal(prompt.text, en.aiChat[prompt.id]);
    assert.equal(prompt.ask, vi.aiChat[prompt.id]);
    assert.ok(prompt.text && prompt.ask && prompt.text !== prompt.ask);
  }
  assert.deepEqual(buildAssistantPrompts(null), []);
  for (const dict of [vi, en]) {
    assert.ok(dict.member.dashboard.aiChat.open);
    assert.ok(dict.member.dashboard.aiChat.suggestionsLabel);
  }
});

function pendingHarness(initial) {
  const state = { ...initial };
  const sent = [];
  const inputs = [];
  let consumed = 0;
  const send = (text) => sent.push(text);
  const setInput = (text) => inputs.push(text);
  const onConsumed = () => { consumed += 1; };
  const view = mount(() => usePendingQuestion({ ...state, send, setInput, onConsumed }));
  return { state, sent, inputs, view, consumed: () => consumed };
}

test("câu kèm theo: chờ trợ lý sẵn sàng rồi gửi đúng một lần", () => {
  const pending = { id: 1, text: "Cha mẹ của tôi là ai?" };
  const page = pendingHarness({ pending, canSend: false, blocked: false });
  assert.deepEqual(page.sent, []);
  page.state.canSend = true;
  page.view.rerender();
  page.view.rerender();
  assert.deepEqual(page.sent, ["Cha mẹ của tôi là ai?"]);
  assert.equal(page.consumed(), 1);

  page.state.pending = { id: 2, text: "Gia phả có bao nhiêu người?" };
  page.view.rerender();
  assert.equal(page.sent.length, 2, "câu mới (id khác) thì gửi tiếp");
});

test("câu kèm theo: chưa hỏi được (chưa chọn người, chưa có dòng họ) thì đặt vào ô nhập, không gửi", () => {
  const page = pendingHarness({ pending: { id: 3, text: "Sắp tới có giỗ ai không?" }, canSend: false, blocked: true });
  page.state.canSend = true;
  page.view.rerender();
  assert.deepEqual(page.sent, []);
  assert.deepEqual(page.inputs, ["Sắp tới có giỗ ai không?"]);
  assert.equal(page.consumed(), 1);
});

test("không có câu kèm theo thì không làm gì", () => {
  const page = pendingHarness({ pending: null, canSend: true, blocked: false });
  assert.deepEqual([page.sent, page.inputs, page.consumed()], [[], [], 0]);
});
