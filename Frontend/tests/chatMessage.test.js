import test from "node:test";
import assert from "node:assert/strict";

import { getChoiceLabel, getClarificationOptions, getMessageText } from "../src/features/ai-chat/model/chatMessage.js";

test("getMessageText đọc content, message hoặc answer", () => {
  assert.equal(getMessageText({ content: "Chào" }), "Chào");
  assert.equal(getMessageText({ message: "Lịch sử" }), "Lịch sử");
  assert.equal(getMessageText({ answer: "Thô" }), "Thô");
  assert.equal(getMessageText(null), "");
});

test("getClarificationOptions giữ dạng candidates cũ, chỉ hiện đời khi không có mô tả", () => {
  const options = getClarificationOptions({
    candidates: [
      { id: 7, name: "Nguyễn Văn Hòa", generation: 4 },
      { id: 9, name: "Nguyễn Văn Hòa", description: "Nguyễn Văn Hòa (con ông Tư)" },
      { id: 11, name: "Lê Hoa" },
    ],
  });
  assert.deepEqual(options.map(({ id, label, hint, generation, showGeneration }) => ({ id, label, hint, generation, showGeneration })), [
    { id: 7, label: "Nguyễn Văn Hòa", hint: null, generation: 4, showGeneration: true },
    { id: 9, label: "Nguyễn Văn Hòa (con ông Tư)", hint: null, generation: null, showGeneration: false },
    { id: 11, label: "Lê Hoa", hint: null, generation: null, showGeneration: true },
  ]);
  assert.equal(options[0].raw.name, "Nguyễn Văn Hòa");
});

test("getClarificationOptions đọc metadata.clarification.options (L10) khi không có candidates", () => {
  const options = getClarificationOptions({
    candidates: [],
    metadata: { clarification: { kind: "ambiguous_word", options: [{ id: "mo-me", label: "Mợ (vợ của cậu)", hint: "miền Bắc" }, { id: null, label: "bỏ" }, { id: "x", label: "" }] } },
  });
  assert.deepEqual(options.map(({ id, label, hint, showGeneration }) => ({ id, label, hint, showGeneration })), [
    { id: "mo-me", label: "Mợ (vợ của cậu)", hint: "miền Bắc", showGeneration: false },
  ]);
  assert.deepEqual(getClarificationOptions({}), []);
});

test("getChoiceLabel giữ thứ tự nhãn cũ: label, mô tả, rồi tên kèm đời", () => {
  const t = (key, vars = {}) => (vars.n ? `${key}:${vars.n}` : key);
  assert.equal(getChoiceLabel({ label: "A", description: "B" }, t), "A");
  assert.equal(getChoiceLabel({ name: "Hòa", description: "Hòa (đời 4)" }, t), "Hòa (đời 4)");
  assert.equal(getChoiceLabel({ name: "Hòa", generation: 4 }, t), "HòaaiChat.generationParen:4");
});
