import test from "node:test";
import assert from "node:assert/strict";

import { buildContextualSuggestions, buildWelcomeSuggestions } from "../src/features/ai-chat/model/followUps.js";

const t = (key, vars = {}) => (vars.name ? `${key}:${vars.name}` : key);
const user = (content) => ({ role: "user", content });
const bot = (metadata, extra = {}) => ({ role: "assistant", content: "Đáp", metadata, ...extra });
const suggest = (messages, extra = {}) => buildContextualSuggestions({ messages, ready: true, t, ...extra }).map((item) => item.text);

test("màn chào: ba câu máy chủ dựng từ tên người thật, thiếu thì bù câu mẫu, không lặp", () => {
  const four = ["Ai là cha của Quản?", "Con của Tổ là ai?", "Ông nội tôi là ai?", "Dòng họ này có mấy đời?"];
  assert.deepEqual(buildWelcomeSuggestions({ apiSuggestions: four, t }).map((item) => item.text), four.slice(0, 3));
  assert.deepEqual(buildWelcomeSuggestions({ apiSuggestions: ["Một câu?", "một câu"], t }).map((item) => item.text), ["Một câu?", "aiChat.example1", "aiChat.example2"]);
  assert.equal(buildWelcomeSuggestions({ t }).length, 3);
});

test("dùng câu máy chủ gợi ý cho đúng câu trả lời cuối, bỏ câu vừa hỏi, tối đa 3", () => {
  const messages = [
    user("Trần Văn Tổ là gì của tôi?"),
    bot({ intent: "find_relationship", suggestions: ["Trần Văn Tổ là gì của tôi?", { text: "Vợ của Tổ là ai?" }, "Con của Tổ là ai?", "Ngày giỗ của Tổ?", "Tổ sinh năm nào?"] }),
  ];
  assert.deepEqual(suggest(messages), ["Vợ của Tổ là ai?", "Con của Tổ là ai?", "Ngày giỗ của Tổ?"]);
});

test("câu trả lời không kèm gợi ý thì dùng bộ câu theo intent, không giữ gợi ý của người đã hỏi trước đó", () => {
  const before = [user("Tổ là ai?"), bot({ intent: "person_info", suggestions: ["Vợ của Tổ là ai?", "Con của Tổ là ai?"] })];
  assert.deepEqual(suggest([...before, user("Gia phả có bao nhiêu người?"), bot({ intent: "stats_count" })]), ["aiChat.askGenerationCount", "aiChat.askEldest", "aiChat.askFirstGeneration"]);
  assert.deepEqual(suggest([user("x"), bot({ intent: "events_upcoming" })]), ["aiChat.askUpcomingAnniversary", "aiChat.askBirthdaysThisMonth", "aiChat.example3"]);
  assert.deepEqual(suggest([user("x"), bot({ intent: "find_by_kinship" })]), ["aiChat.askMyParents", "aiChat.example2", "aiChat.askMyGeneration"]);
  assert.deepEqual(suggest([user("x"), bot({ intent: "unknown" })]), ["aiChat.askMyParents", "aiChat.askPeopleCount", "aiChat.askUpcomingAnniversary"]);
  assert.equal(suggest([user("x"), bot(null)]).length, 3);
});

test("biết tên người đang nói tới thì hỏi tiếp về người đó", () => {
  assert.deepEqual(suggest([user("x"), bot({ intent: "find_relationship", targetPerson: { name: "Nguyễn Văn Khải" } })]), [
    "aiChat.suggestPersonBirth:Nguyễn Văn Khải", "aiChat.suggestPersonChildren:Nguyễn Văn Khải", "aiChat.suggestPersonParents:Nguyễn Văn Khải",
  ]);
});

test("không gợi ý khi màn chào đang hiện, đang chọn người, đang hỏi lại hoặc vừa báo lỗi", () => {
  assert.deepEqual(suggest([]), []);
  assert.deepEqual(suggest([user("x"), bot({})], { needsPersonSelection: true }), []);
  assert.deepEqual(suggest([user("x"), bot({ needsClarification: true, suggestions: ["A?", "B?"] })]), []);
  assert.deepEqual(suggest([user("x"), bot({}, { isError: true })]), []);
});

test("đang chờ câu trả lời đầu tiên thì giữ câu máy chủ, trừ câu vừa hỏi", () => {
  assert.deepEqual(suggest([user("Ông nội tôi là ai?")], { apiSuggestions: ["Ông nội tôi là ai?", { text: "Cha của ông Khải là ai?" }] }), ["Cha của ông Khải là ai?"]);
});

test("giao diện tiếng Anh hiện câu tiếng Anh nhưng gửi câu tiếng Việt, và loại đúng câu đã gửi", () => {
  const en = (key, vars = {}) => (vars.lng === "vi" ? `vi:${key}` : `en:${key}`);
  const [first] = buildContextualSuggestions({ messages: [user("vi:aiChat.askGenerationCount"), bot({ intent: "stats_count" })], ready: true, t: en });
  assert.deepEqual([first.text, first.ask], ["en:aiChat.askEldest", "vi:aiChat.askEldest"]);
});
