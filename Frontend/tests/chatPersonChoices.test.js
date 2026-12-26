import test from "node:test";
import assert from "node:assert/strict";

import { getChoiceLabel, getPersonChoices } from "../src/features/ai-chat/model/chatMessage.js";

const t = (key, vars = {}) => (vars.n ? `${key}:${vars.n}` : key);
const answer = (extra = {}) => ({
  metadata: {
    intent: "person_info", subjectPerson: null,
    people: [{ id: 1, name: "Trần Văn Tổ" }, { id: 3, name: "Trần Văn Quản" }],
    resolvedData: { subtype: "overview", data: [{ id: 1, generation: 1 }, { id: 3, generation: null }] },
    ...extra,
  },
});

test("getPersonChoices: tên khớp nhiều người thì cho chọn, kèm đời khi biết", () => {
  const choices = getPersonChoices(answer());
  assert.deepEqual(choices.map(({ label, generation, showGeneration }) => ({ label, generation, showGeneration })), [
    { label: "Trần Văn Tổ", generation: 1, showGeneration: true },
    { label: "Trần Văn Quản", generation: null, showGeneration: false },
  ]);
  assert.equal(choices[1].raw.askName, "Trần Văn Quản");
});

test("getPersonChoices: không hiện khi đã rõ người, câu hỏi khác, hoặc tên trùng hệt nhau", () => {
  assert.deepEqual(getPersonChoices(answer({ subjectPerson: { id: 1 } })), []);
  assert.deepEqual(getPersonChoices(answer({ intent: "list_children" })), []);
  assert.deepEqual(getPersonChoices(answer({ resolvedData: { subtype: "birth" } })), []);
  assert.deepEqual(getPersonChoices(answer({ people: [{ id: 1, name: "Hòa" }, { id: 2, name: "hòa" }] })), []);
  assert.deepEqual(getPersonChoices({}), []);
});

test("getChoiceLabel giữ thứ tự nhãn cũ: label, mô tả, rồi tên kèm đời", () => {
  assert.equal(getChoiceLabel({ label: "A", description: "B" }, t), "A");
  assert.equal(getChoiceLabel({ name: "Hòa", description: "Hòa (đời 4)" }, t), "Hòa (đời 4)");
  assert.equal(getChoiceLabel({ name: "Hòa", generation: 4 }, t), "HòaaiChat.generationParen:4");
});
