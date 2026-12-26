// Tài khoản, giao việc và bản nháp AI dùng chung quy tắc ở shared/utils/livingStatus.js: chưa rõ thì không coi là đã mất.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import * as shared from "../src/shared/utils/livingStatus.js";
import * as treeModel from "../src/features/tree/model/livingStatus.js";
import { isDeceasedMember, toEditForm } from "../src/features/manager/model/accountForms.js";
import { isAssignableMember } from "../src/features/events-tasks/model/taskMembers.js";

// Một số import tương đối trong trình sửa cây thiếu đuôi .js (như tests/treeEditorModels.test.js).
const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(specifier.startsWith(".") && !specifier.endsWith(".js") ? specifier + ".js" : specifier, context);
  },
});
const { normalizeAiDraftMembers } = await import("../src/features/tree/utils/tree-editor/genealogyAiDraft.js");
hook.deregister();

const { livingFlag, livingStatus, saysDeceased, saysLiving } = shared;

test("phần cây xuất lại đúng các hàm của shared", () => {
  assert.equal(treeModel.livingStatus, shared.livingStatus);
  assert.equal(treeModel.isKnownDeceased, shared.isKnownDeceased);
  assert.equal(treeModel.LIVING_STATUS, shared.LIVING_STATUS);
});

test("livingFlag đọc cờ viết lỏng: 1, 0 hoặc null khi không đọc ra", () => {
  for (const value of [1, "1", true, "true", "Living", " ALIVE ", "còn sống", "CÒN SỐNG", "con song"]) assert.equal(livingFlag(value), 1, String(value));
  for (const value of [0, "0", false, "false", " DEAD ", "Deceased", "đã mất", "ĐÃ MẤT", "da mat", "mất", "lost"]) assert.equal(livingFlag(value), 0, String(value));
  for (const value of [null, undefined, "", "  ", "unknown", "active", "abc", 2, -1, {}]) assert.equal(livingFlag(value), null, String(value));
  assert.equal(saysDeceased("0"), false);
  assert.equal(saysLiving("1"), false);
  assert.equal(livingStatus({ is_living: livingFlag("abc") }), "unknown");
});

test("tài khoản: chỉ người chắc chắn đã mất mới bị coi là đã mất", () => {
  for (const member of [{ is_living: 0 }, { is_living: "dead" }, { is_living: 1, death_date: "2020-01-01" }, { death_date: "2020-01-01" }]) {
    assert.equal(isDeceasedMember(member), true, JSON.stringify(member));
  }
  for (const member of [{}, null, { is_living: null }, { is_living: "" }, { is_living: 1 }, { is_living: "abc" }]) {
    assert.equal(isDeceasedMember(member), false, JSON.stringify(member));
  }
  assert.equal(toEditForm({ is_living: null }).is_living, "1");
  assert.equal(toEditForm({ is_living: 0 }).is_living, "0");
});

test("giao việc: người chưa rõ vẫn được giao, người đã mất thì không", () => {
  const member = { account_id: 4, role_id: 3, status: "active" };
  for (const extra of [{}, { is_living: null }, { is_living: "" }, { is_living: 1 }, { member_status: "0" }, { life_status: "active" }]) {
    assert.equal(isAssignableMember({ ...member, ...extra }), true, JSON.stringify(extra));
  }
  for (const extra of [{ is_living: 0 }, { living: "dead" }, { is_living: 1, death_date: "2020-01-01" }, { is_living: 1, life_status: "Đã mất" }]) {
    assert.equal(isAssignableMember({ ...member, ...extra }), false, JSON.stringify(extra));
  }
});

test("bản nháp AI: không nói tình trạng thì là chưa rõ, không tự thành đã mất", () => {
  const draft = (member) => normalizeAiDraftMembers([member])[0];
  assert.equal(draft({ full_name: "A" }).is_living, "");
  assert.equal(draft({ full_name: "A", status: "active" }).is_living, "");
  assert.equal(draft({ full_name: "A", is_living: "còn sống" }).is_living, "1");
  assert.equal(draft({ full_name: "A", living_status: "deceased" }).is_living, "0");
  assert.deepEqual([draft({ death_year: 1990 }).is_living, draft({ death_year: 1990 }).death_year], ["0", "1990"]);
  assert.deepEqual([draft({ death_date: "1990-02-03" }).is_living, draft({ death_date: "1990-02-03" }).death_date], ["0", "1990-02-03"]);
  const living = draft({ is_living: true, death_year: 1990, death_date: "1990-02-03" });
  assert.deepEqual([living.is_living, living.death_year, living.death_date], ["1", "", ""]);
});

test("ba nơi ngoài quy tắc chung không còn tự so sánh is_living", () => {
  for (const file of ["features/manager/model/accountForms.js", "features/events-tasks/model/taskMembers.js", "features/tree/utils/tree-editor/genealogyAiDraft.js"]) {
    const source = readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
    assert.match(source, /shared\/utils\/livingStatus\.js/, file);
    assert.doesNotMatch(source, /"dead"|"deceased"|Number\([^)]*is_living\)\s*[!=]==?\s*[01]/, file);
  }
});
