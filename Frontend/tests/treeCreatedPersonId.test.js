import test from "node:test";
import assert from "node:assert/strict";
import "./helpers.reactHarness.js";

const { extractCreatedPersonId } = await import("../src/features/tree/utils/tree-editor/treePersonUtils.js");

test("ưu tiên mã trực tiếp khi máy chủ trả nhiều lớp dữ liệu", () => {
  assert.equal(extractCreatedPersonId({ id: "12", person_id: 13, data: { id: 14 } }), 12);
  assert.equal(extractCreatedPersonId({ person_id: "13", person: { id: 14 } }), 13);
});

test("đọc cả hai kiểu bọc phản hồi và hồ sơ lồng bên trong", () => {
  for (const key of ["data", "result"]) {
    assert.equal(extractCreatedPersonId({ [key]: { id: "21" } }), 21);
    assert.equal(extractCreatedPersonId({ [key]: { person_id: "22" } }), 22);
    assert.equal(extractCreatedPersonId({ [key]: { person: { id: "23" } } }), 23);
  }
});

test("bỏ qua mã không hữu hạn, âm và rỗng để tìm mã hợp lệ phía sau", () => {
  const response = { id: Infinity, person_id: -1, person: { id: "" }, data: { id: 0 }, result: { id: 8 } };
  assert.equal(extractCreatedPersonId(response), 8);
});

test("không lấy nhầm mã tài khoản hoặc mã dòng họ khi thiếu mã người", () => {
  for (const value of [null, {}, { account_id: 9, clan_id: 3 }, { data: { person: null } }]) {
    assert.equal(extractCreatedPersonId(value), null);
  }
});
