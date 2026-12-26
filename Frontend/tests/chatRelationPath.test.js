import test from "node:test";
import assert from "node:assert/strict";

import { buildRelationPath, getMentionedPeople } from "../src/features/ai-chat/model/relationPath.js";

const WORDS = {
  "aiChat.you": "Bạn", "aiChat.kinPaternalGrandfather": "ông nội", "aiChat.kinMaternalGrandmother": "bà ngoại",
};
const t = (key, vars = {}) => (key === "aiChat.stepOf" ? `${vars.relation} của ${vars.of}` : WORDS[key] || key);
const step = (toPersonId, toName, edgeLabel, extra = {}) => ({ toPersonId, toName, edgeLabel, ...extra });
const build = (metadata, currentMemberId = 1) => buildRelationPath({ metadata }, { currentMemberId, t });
const flat = (path) => path.items.map(({ id, name, relation }) => [id, name, relation]);

test("Bạn → cha (A) → ông nội (B): bước cuối dùng quan hệ máy chủ kết luận", () => {
  const path = build({
    relationshipPath: ["father", "father"], pathNodes: [1, 2, 3], relationshipLabel: "ông nội",
    sourcePerson: { id: 1, name: "Mai" }, targetPerson: { id: 3, name: "Trần Văn B" },
    evidence: { steps: [step(2, "Trần Văn A", "cha"), step(3, "Trần Văn B", "cha")] },
  });
  assert.equal(path.label, "ông nội");
  assert.deepEqual(flat(path), [[1, "Bạn", ""], [2, "Trần Văn A", "cha"], [3, "Trần Văn B", "ông nội"]]);
});

test("bước giữa gọi theo ông bà khi rõ nghĩa, xa hơn thì gọi theo tên người liền trước", () => {
  const path = build({
    relationshipPath: ["father", "father", "younger_brother", "son", "son"], pathNodes: [1, 2, 3, 4, 5, 6], relationshipLabel: "em họ",
    evidence: { steps: [step(2, "A", "cha"), step(3, "B", "cha"), step(4, "C", "em trai"), step(5, "D", "con trai"), step(6, "E", "con trai")] },
  });
  assert.deepEqual(path.items.map((item) => item.relation), ["", "cha", "ông nội", "em trai của ông nội", "con trai của C", "em họ"]);
});

test("so hai người khác: đầu đường là tên người, người hỏi đứng giữa hoặc cuối thì ghi Bạn", () => {
  const metadata = {
    relationshipPath: ["father", "mother"], pathNodes: [5, 3, 2], relationshipLabel: "bà nội",
    sourcePerson: { id: 5, name: "Nam" }, targetPerson: { id: 2, name: "Hiền" },
    evidence: { steps: [step(3, "Quản", "cha"), step(2, "Hiền", "mẹ")] },
  };
  assert.deepEqual(flat(build(metadata, 3)), [[5, "Nam", ""], [3, "Bạn", "cha"], [2, "Hiền", "bà nội"]]);
  assert.deepEqual(flat(build(metadata, 2)).at(-1), [2, "Bạn", "bà nội"]);
});

test("máy chủ không gửi evidence: thiếu tên người giữa thì chỉ hiện quan hệ, vẫn bấm được theo id", () => {
  const path = build({
    relationshipPath: ["older_brother", "son"], pathNodes: [1, 2, 3], relationshipLabel: "cháu", targetPerson: { id: 3, name: "Nam" },
    pathVisualizer: { edges: [{ label: "anh trai" }, { label: "con trai" }] },
  });
  assert.deepEqual(flat(path), [[1, "Bạn", ""], [2, "", "anh trai"], [3, "Nam", "cháu"]]);
});

test("pathPeople: dùng đúng tên, thứ tự máy chủ gửi; người bị ẩn không có id; kèm câu giải thích", () => {
  const path = build({
    relationshipPath: ["father", "younger_brother", "son"], pathNodes: [1, 2, 3, null], relationshipLabel: "em họ",
    pathPeople: [{ id: 1, name: "Mai" }, { id: 2, name: "Lực" }, { id: 3, name: "Vô" }, { id: null, name: "một người thân" }],
    pathVisualizer: { edges: [{ label: "cha" }, { label: "em trai" }, { label: "con trai" }] },
    kinshipReason: "Gọi là em họ vì ...",
  });
  assert.deepEqual(flat(path), [[1, "Bạn", ""], [2, "Lực", "cha"], [3, "Vô", "em trai của cha"], [null, "một người thân", "em họ"]]);
  assert.equal(path.reason, "Gọi là em họ vì ...");
});

test("người bị ẩn vì quyền riêng tư: không mở được trên cây", () => {
  const path = build({
    relationshipPath: ["father", "father"], pathNodes: [1, 2, 3], relationshipLabel: "ông nội", targetPerson: { id: 3, name: "B" },
    evidence: { steps: [step(2, "một người thân", "cha", { restricted: true }), step(3, "B", "cha")] },
  });
  assert.deepEqual(flat(path)[1], [null, "một người thân", "cha"]);
});

test("không có một đường duy nhất thì không vẽ", () => {
  assert.equal(build({ relationshipPath: [], pathNodes: [] }), null);
  assert.equal(build({}), null);
  assert.equal(buildRelationPath(null, { t }), null);
});

test("getMentionedPeople: danh sách từ 2 người, bỏ trùng; không hiện khi có đường quan hệ hoặc đang hỏi lại", () => {
  const people = [{ id: 1, name: "Tổ" }, { id: 2, name: "Hiền" }, { id: 1, name: "Tổ" }];
  assert.deepEqual(getMentionedPeople({ metadata: { people } }), [{ id: 1, name: "Tổ" }, { id: 2, name: "Hiền" }]);
  assert.deepEqual(getMentionedPeople({ metadata: { people: people.slice(0, 1) } }), []);
  assert.deepEqual(getMentionedPeople({ metadata: { people, relationshipPath: ["father"] } }), []);
  assert.deepEqual(getMentionedPeople({ metadata: { people, needsClarification: true } }), []);
  assert.deepEqual(getMentionedPeople({}), []);
});
