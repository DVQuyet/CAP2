import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  LAYOUT_BATCH_SIZE,
  applyCreatedPerson,
  applyUpdatedPerson,
  buildCreatePersonBody,
  buildLayoutBatch,
  buildUpdatePersonPayload,
  clearSelectedIfDeleted,
  createPendingLayout,
  enqueueLayoutInto,
  pendingLayoutCount,
  removePersonById,
  restoreLayoutAfterFailure,
} from "../src/features/tree/utils/tree-editor/treeEditorOps.js";
import { snap, snapLine } from "../src/features/tree/model/geometry.js";

const normalizeCardSize = (item) => ({ width: Number(item.width) || 200, height: Number(item.height) || 100 });

// ───────── Sửa người ─────────
const baseForm = { first_name: "An", gender: "1", generation: "3", branch: "", birth_year: "1990", role_id: "", account_email: "x@y.vn", account_password: "pw", child_order: "" };

test("sửa người: ép kiểu gender/generation/branch, bỏ trường chỉ-dùng-trong-form và role/account rỗng", () => {
  const payload = buildUpdatePersonPayload({
    form: baseForm, historicalPayload: { birth_date: "1990-01-01" },
    selectedPerson: { id: 7 }, canEditAll: true, wantsCreateAccount: false, accountEmail: "", accountPassword: "",
  });
  assert.equal(payload.gender, 1);
  assert.equal(payload.generation, 3);
  assert.equal(payload.branch, null);
  assert.equal(payload.birth_date, "1990-01-01");
  for (const k of ["birth_year", "death_year", "birth_lunar_leap", "death_lunar_leap", "role_id", "account_email", "account_password"]) {
    assert.equal(k in payload, false, "không được gửi " + k);
  }
});

test("sửa người: gender rỗng thành null, generation lỗi thành 1, branch số", () => {
  const payload = buildUpdatePersonPayload({
    form: { ...baseForm, gender: "", generation: "abc", branch: " 2 " },
    historicalPayload: {}, selectedPerson: {}, canEditAll: false, wantsCreateAccount: false,
  });
  assert.equal(payload.gender, null);
  assert.equal(payload.generation, 1);
  assert.equal(payload.branch, 2);
});

test("sửa người: role_id chỉ gửi khi có tài khoản + quyền, tạo tài khoản mới ép role 3", () => {
  const withAccount = buildUpdatePersonPayload({
    form: { ...baseForm, role_id: "2" }, historicalPayload: {},
    selectedPerson: { account_id: 5 }, canEditAll: true, wantsCreateAccount: false,
  });
  assert.equal(withAccount.role_id, 2);
  const noRights = buildUpdatePersonPayload({
    form: { ...baseForm, role_id: "2" }, historicalPayload: {},
    selectedPerson: { account_id: 5 }, canEditAll: false, wantsCreateAccount: false,
  });
  assert.equal("role_id" in noRights, false);
  const createAcc = buildUpdatePersonPayload({
    form: baseForm, historicalPayload: {}, selectedPerson: {}, canEditAll: true,
    wantsCreateAccount: true, accountEmail: "new@x.vn", accountPassword: "Secret#123",
  });
  assert.equal(createAcc.role_id, 3);
  assert.equal(createAcc.account_email, "new@x.vn");
  assert.equal(createAcc.account_password, "Secret#123");
});

test("sửa người: child_order chỉ gửi khi có child_family_id, làm tròn và không âm", () => {
  const mk = (child_order, child_family_id = 9) => buildUpdatePersonPayload({
    form: { ...baseForm, child_order }, historicalPayload: {}, selectedPerson: { child_family_id }, canEditAll: true, wantsCreateAccount: false,
  });
  assert.equal(mk("").child_order, 0);
  assert.equal(mk("2.6").child_order, 3);
  assert.equal(mk("-4").child_order, 0);
  assert.equal(mk("x").child_order, 0);
  assert.equal(mk("2", 0).child_order, "2", "không có child_family_id thì giữ nguyên giá trị form, không chuẩn hóa");
});

test("sửa người: danh sách chỉ đổi đúng người, được chuẩn hóa", () => {
  const people = [{ id: 1, first_name: "A", generation: 1 }, { id: 2, first_name: "B", generation: 1 }];
  const next = applyUpdatedPerson(people, 2, { id: "2", first_name: "B2", generation: "4" });
  assert.deepEqual(next[0], people[0]);
  assert.equal(next[1].first_name, "B2");
  assert.equal(next[1].generation, 4);
  assert.equal(next[1].id, 2);
  assert.notEqual(next, people);
});

// ───────── Thêm người / thêm quan hệ ─────────
test("thêm người: body có clan_id, tree_x/y số, email và tài khoản theo shouldCreateAccount", () => {
  const form = { first_name: "C", gender: "0", generation: "", branch: "1", tree_x: "120", tree_y: "bad", birth_year: "2000", death_lunar_leap: "0" };
  const withAcc = buildCreatePersonBody({ form, historicalPayload: { death_date: null }, clanId: 11, accountEmail: "a@b.vn", accountPassword: "Pw#12345", shouldCreateAccount: true });
  assert.equal(withAcc.clan_id, 11);
  assert.equal(withAcc.gender, 0);
  assert.equal(withAcc.generation, 1);
  assert.equal(withAcc.branch, 1);
  assert.equal(withAcc.tree_x, 120);
  assert.equal(withAcc.tree_y, 0);
  assert.equal(withAcc.email, "a@b.vn");
  assert.equal(withAcc.account_email, "a@b.vn");
  assert.equal(withAcc.account_password, "Pw#12345");
  assert.equal("birth_year" in withAcc, false);
  assert.equal("death_lunar_leap" in withAcc, false);
  const noAcc = buildCreatePersonBody({ form, historicalPayload: {}, clanId: 11, accountEmail: "", accountPassword: "", shouldCreateAccount: false });
  assert.equal(noAcc.email, null);
  assert.equal(noAcc.account_email, null);
  assert.equal(noAcc.account_password, null);
});

test("thêm người: thêm mới vào cuối, hoặc gộp khi id đã có (không nhân đôi)", () => {
  const people = [{ id: 1, first_name: "A" }];
  const added = applyCreatedPerson(people, { id: 2, first_name: "B" });
  assert.deepEqual(added.map((p) => p.id), [1, 2]);
  const merged = applyCreatedPerson(added, { id: "2", first_name: "B2", tree_x: 40 });
  assert.equal(merged.length, 2);
  assert.equal(merged[1].first_name, "B2");
  assert.equal(merged[1].tree_x, 40);
  assert.equal(people.length, 1, "không mutate đầu vào");
});

// ───────── Xóa / lưu trữ ─────────
test("xóa người: bỏ đúng người; bỏ chọn chỉ khi đang chọn người bị xóa", () => {
  const people = [{ id: 1 }, { id: 2 }, { id: 3 }];
  assert.deepEqual(removePersonById(people, 2).map((p) => p.id), [1, 3]);
  assert.equal(removePersonById(people, 99).length, 3);
  assert.equal(clearSelectedIfDeleted("2", 2), null);
  assert.equal(clearSelectedIfDeleted(2, 2), null);
  assert.equal(clearSelectedIfDeleted(5, 2), 5);
  assert.equal(clearSelectedIfDeleted(null, 2), null);
});

// ───────── Lưu bố cục ─────────
test("bố cục: hàng đợi snap tọa độ, bỏ id lỗi, gộp theo khóa", () => {
  const pending = createPendingLayout();
  enqueueLayoutInto(pending, {
    nodes: [{ person_id: 4, tree_x: 13, tree_y: 27 }, { id: 4, tree_x: 101, tree_y: 99 }, { person_id: 0, tree_x: 1, tree_y: 1 }, { person_id: "x" }],
    lineRoutes: [{ family_id: 8, route_key: "midY", value: 33 }, { familyId: 8, value: 5 }, { family_id: "z", value: 1 }],
    cardSizes: [{ person_id: 4, width: 250, height: 120 }, { person_id: -1 }],
  }, normalizeCardSize);
  assert.equal(pending.nodes.size, 1);
  // node trùng id: bản sau thắng, và tọa độ đã snap
  assert.deepEqual(pending.nodes.get(4), { person_id: 4, tree_x: snap(101), tree_y: snap(99) });
  assert.deepEqual([...pending.lineRoutes.keys()].sort(), ["8:baseY", "8:midY"]);
  assert.equal(pending.lineRoutes.get("8:midY").value, snapLine(33));
  assert.deepEqual(pending.cardSizes.get("4"), { width: 250, height: 120 });
  assert.equal(pendingLayoutCount(pending), 4);
  assert.equal(LAYOUT_BATCH_SIZE, 5);
});

test("bố cục: payload batch đúng khóa gửi /tree/layout/batch và gom route theo family", () => {
  const pending = createPendingLayout();
  pending.nodes.set(4, { person_id: 4, tree_x: 80, tree_y: 160 });
  pending.lineRoutes.set("8:baseY", { family_id: 8, route_key: "baseY", value: 40 });
  pending.lineRoutes.set("8:midY", { family_id: 8, route_key: "midY", value: 60 });
  pending.lineRoutes.set("9:baseY", { family_id: 9, value: 20 });
  pending.cardSizes.set("4", { width: 250, height: 120 });
  const batch = buildLayoutBatch(pending, 11, "client-1");
  assert.deepEqual(batch.payload, {
    clan_id: 11,
    client_layout_id: "client-1",
    nodes: [{ person_id: 4, tree_x: 80, tree_y: 160 }],
    line_routes: { 8: { baseY: 40, midY: 60 }, 9: { baseY: 20 } },
    card_sizes: { 4: { width: 250, height: 120 } },
  });
});

test("bố cục: lưu lỗi thì trả lại thay đổi nhưng không ghi đè thay đổi mới hơn", () => {
  const pending = createPendingLayout();
  pending.nodes.set(4, { person_id: 4, tree_x: 80, tree_y: 160 });
  pending.nodes.set(5, { person_id: 5, tree_x: 0, tree_y: 0 });
  pending.lineRoutes.set("8:baseY", { family_id: 8, route_key: "baseY", value: 40 });
  pending.cardSizes.set("4", { width: 250, height: 120 });
  const batch = buildLayoutBatch(pending, 1, "c");

  const current = createPendingLayout();
  current.nodes.set(4, { person_id: 4, tree_x: 999, tree_y: 999 }); // sửa mới trong lúc chờ
  restoreLayoutAfterFailure(current, batch);
  assert.equal(current.nodes.get(4).tree_x, 999);
  assert.deepEqual(current.nodes.get(5), { person_id: 5, tree_x: 0, tree_y: 0 });
  assert.deepEqual(current.lineRoutes.get("8:baseY"), { family_id: 8, route_key: "baseY", value: 40 });
  assert.deepEqual(current.cardSizes.get("4"), { width: 250, height: 120 });
});

// ───────── Bảo vệ nối dây giữa editor và API (bắt lỗi khi tách file làm rơi lời gọi) ─────────
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const editor = read("../src/features/tree/components/FamilyTreeEditor.jsx");
const apiSrc = read("../src/features/tree/api.js");

test("editor vẫn gọi đủ API thêm/sửa/xóa/quan hệ/bố cục và dùng ops đã tách", () => {
  const layout = read("../src/features/tree/hooks/useTreeLayout.js");
  const hooks = {
    useTreeCreatePerson: ["createPersonAPI(createBody)", "buildCreatePersonBody(", "applyCreatedPerson("],
    useTreePersonActions: [
      "updatePersonAPI(selectedPerson.id, payload)", "deletePersonAPI(selectedPerson.id)",
      "deletePersonAPI(person.id)", "buildUpdatePersonPayload(", "applyUpdatedPerson(", "removePersonById(",
    ],
    useTreeRelations: ["linkRelationsAPI(", "previewRelationsAPI(payload)"],
    useTreeLayout: ["saveTreeLayoutAPI(nextPeople, clan?.id"],
    useTreeLayoutQueue: ["saveTreeLayoutBatchAPI(batch.payload)", "buildLayoutBatch(", "enqueueLayoutInto(", "restoreLayoutAfterFailure("],
  };
  for (const [hook, calls] of Object.entries(hooks)) {
    const caller = hook === "useTreeLayoutQueue" ? layout : editor;
    assert.ok(caller.includes(hook + "("), "Thiếu lời gọi " + hook);
    const source = read(`../src/features/tree/hooks/${hook}.js`);
    for (const call of calls) assert.ok(source.includes(call), hook + " thiếu lời gọi: " + call);
  }
});

test("api.js giữ đúng endpoint và method của thêm/sửa/xóa/bố cục", () => {
  const block = (name) => {
    const start = apiSrc.indexOf("export const " + name);
    assert.ok(start >= 0, "thiếu " + name);
    return apiSrc.slice(start, apiSrc.indexOf("\nexport ", start + 10));
  };
  assert.match(block("createPersonAPI"), /"\/people"[\s\S]*method: "POST"/);
  assert.match(block("updatePersonAPI"), /\/people\/\$\{personId\}[\s\S]*method: "PATCH"/);
  assert.match(block("deletePersonAPI"), /\/people\/\$\{personId\}[\s\S]*method: "DELETE"/);
  assert.match(block("saveTreeLayoutAPI"), /family-tree\/layout[\s\S]*method: "PATCH"/);
  assert.match(block("saveTreeLayoutBatchAPI"), /"\/tree\/layout\/batch"[\s\S]*method: "POST"/);
});

test("FORM_ONLY_FIELDS trong ops khớp danh sách gốc ở historicalDates", () => {
  const src = read("../src/features/tree/utils/tree-editor/historicalDates.js");
  const m = src.match(/FORM_ONLY_FIELDS = (\[[^\]]*\])/);
  assert.ok(m);
  assert.deepEqual(JSON.parse(m[1]), ["birth_year", "death_year", "birth_lunar_leap", "death_lunar_leap"]);
});
