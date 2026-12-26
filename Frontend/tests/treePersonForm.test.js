import test from "node:test";
import assert from "node:assert/strict";
import "./helpers.reactHarness.js";

const { personToForm, fullName, personIdentityKey } = await import("../src/features/tree/utils/tree-editor/treePersonUtils.js");

test("người mới khác hồ sơ cũ chưa rõ tình trạng sống", () => {
  const empty = personToForm(null);
  assert.deepEqual([empty.generation, empty.is_living, empty.role_id, empty.gender], ["1", "1", "", ""]);
  assert.equal(personToForm({ id: 7, is_living: null }).is_living, "unknown");
});

test("giữ số 0 của trường chọn, thứ tự cũ và địa chỉ thư, luôn xóa mật khẩu", () => {
  const form = personToForm({
    gender: 0, role_id: 0, branch: 0, child_sort_order: 4,
    account_email: "a@example.test", account_password: "old",
  });
  assert.deepEqual([form.gender, form.role_id, form.branch, form.child_order], ["0", "0", "0", 4]);
  assert.deepEqual([form.account_email, form.account_password], ["a@example.test", ""]);
});

test("ngày sinh chỉ biết năm giữ độ chính xác và nguồn tư liệu", () => {
  const form = personToForm({
    birth_date: "1900-01-01", birth_date_precision: "approximate", source_type: "oral", source_note: "Lời kể",
  });
  assert.deepEqual([form.birth_year, form.birth_date_precision], ["1900", "approximate"]);
  assert.deepEqual([form.source_type, form.source_note], ["oral", "Lời kể"]);
});

test("tên bỏ qua phần đệm trống, định danh phân biệt tài khoản và thẻ cùng số", () => {
  const person = { id: "7", surname: "Đinh", middle_name: null, first_name: "Hòa" };
  assert.equal(fullName(person), "Đinh Hòa");
  assert.equal(fullName({ ...person, display_name: "Hà" }), "Hà");
  assert.equal(fullName(null, "—"), "—");
  assert.equal(personIdentityKey(person), "person:7");
  assert.equal(personIdentityKey({ ...person, account_id: "7" }), "account:7");
});
