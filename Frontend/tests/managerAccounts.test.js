import test from "node:test";
import assert from "node:assert/strict";
import {
  accountFieldValue, createAccountPayload, createPasswordError, editAccountPayload,
  editPasswordError, emptyCreateForm, emptyEditForm, isDeceasedMember, toEditForm,
} from "../src/features/manager/model/accountForms.js";
import {
  filterMembers, getGenderLabel, getLivingLabel, getStatusLabel, listGenerations, summarizeMembers,
} from "../src/features/manager/model/accountList.js";
import {
  emptyRelationForm, personOptionsFor, relationOptionsFor, selectFamily, selectedChildren,
  toRelationForm, validateRelations,
} from "../src/features/manager/model/accountRelations.js";

const t = (key) => key;
const members = [
  { person_id: 9, account_id: 1, surname: "Nguyễn", first_name: "Hà", gender: 2, generation: 10, status: "pending" },
  { person_id: 8, display_name: "An", gender: "1", generation: 2, status: "no_account", is_living: 0 },
  { account_id: 3, email: "test@example.org", generation: 2, death_date: "2000-05-12" },
];

test("form sửa chuyển ngày, trạng thái và ID, không lấy mật khẩu từ dữ liệu trả về", () => {
  const form = toEditForm({
    role_id: 2, birth_date: "1980-02-29", death_date: "2020-04-09", is_living: 1,
    branch: 0, generation: 4, new_password: "ignored",
  });
  assert.deepEqual(form, {
    ...emptyEditForm, role_id: "2", gender: "", generation: "4", branch: "0",
    birth_date: "29/02/1980", death_date: "09/04/2020", is_living: "0",
  });
  assert.equal(editAccountPayload(form).death_date, "2020-04-09");
  assert.equal(editAccountPayload({ ...form, is_living: "1" }).death_date, null);
  assert.equal(editAccountPayload(form).birth_date, "1980-02-29");
});

test("chỉ lọc ký tự trong tên, giữ khoảng trắng mật khẩu và chỉ gửi clan_id khi là admin", () => {
  for (const name of ["surname", "middle_name", "first_name"]) {
    assert.equal(accountFieldValue(name, "Hải 12-Âu"), "Hải Âu");
  }
  assert.equal(accountFieldValue("email", "a+1@b.vn"), "a+1@b.vn");
  const form = Object.freeze({
    ...emptyCreateForm, email: " a@b.vn ", birth_date: "31/02/2020", clan_id: " 2 ", password: " abc12345 ",
  });
  const payload = createAccountPayload(form, false);
  assert.equal("clan_id" in payload, false);
  assert.equal(payload.birth_date, null);
  assert.equal(payload.email, "a@b.vn");
  assert.equal(payload.password, form.password);
  assert.equal(createAccountPayload(form, true).clan_id, "2");
});

test("kiểm tra mật khẩu theo email, giữ cách xử lý ô trống riêng của tạo và sửa", () => {
  assert.equal(createPasswordError(emptyCreateForm, t), null);
  assert.equal(createPasswordError({ password: " " }, t), "shared.passwordPolicy.too_short");
  assert.equal(editPasswordError({ new_password: " " }, t), null);
  const email = "nguyen123@example.org";
  assert.equal(editPasswordError({ email, new_password: "Nguyen123" }, t), "shared.passwordPolicy.same_as_identity");
  assert.equal(createPasswordError({ email, password: "Nguyen123" }, t), "shared.passwordPolicy.same_as_identity");
});

test("tổng hợp thành viên, sắp đời theo số và nhận diện tình trạng qua nhiều kiểu dữ liệu", () => {
  for (const is_living of [0, false, "0", "false", " DEAD ", "Deceased"]) {
    assert.equal(isDeceasedMember({ is_living }), true);
  }
  assert.equal(isDeceasedMember({}), false);
  assert.deepEqual(listGenerations(members), ["2", "10"]);
  assert.deepEqual(summarizeMembers(members), { total: 3, male: 1, female: 1, living: 1, pending: 1 });
  assert.equal(getGenderLabel("FEMALE", t), "manager.accounts.form.genderFemale");
  assert.equal(getLivingLabel(members[2], t), "manager.accounts.form.statusDead");
  assert.equal(getStatusLabel(null, t), "manager.accounts.status.noAccount");
});

test("tìm tên tiếng Việt, email và kết hợp tất cả bộ lọc", () => {
  const filters = { search: " nguyen ha ", genderFilter: "2", livingFilter: "living", statusFilter: "pending", generationFilter: "10" };
  assert.deepEqual(filterMembers(members, filters), [members[0]]);
  assert.deepEqual(filterMembers(members, { ...filters, livingFilter: "dead" }), []);
  assert.deepEqual(filterMembers(members, { search: "EXAMPLE" }), [members[2]]);
  assert.deepEqual(filterMembers(members, { search: "8", statusFilter: "no_account" }), [members[1]]);
});

test("chọn người thân bỏ người đang sửa nhưng giữ hồ sơ chưa có tài khoản", () => {
  const options = personOptionsFor(members, t);
  assert.equal(options.length, 2);
  assert.equal(options[0].accountId, "1");
  assert.deepEqual(relationOptionsFor(options, members[0]), [{
    personId: "8", accountId: "", label: "An (manager.accounts.form.placeholderGeneration 2)manager.accounts.status.noAccountSuffix",
  }]);
});

test("chọn gia đình duy nhất, đổi vợ/chồng và chuyển danh sách con qua lại", () => {
  const marriage = { family_id: 3, families: [{ id: 4 }], spouse_id: 8, children_ids: [1, 2] };
  const form = toRelationForm({ bloodline: { parent_father_id: 9 }, marriage });
  assert.deepEqual(form, {
    parent_father_id: "9", parent_mother_id: "", family_id: "4", spouse_id: "8", children_ids: "1, 2",
  });
  assert.deepEqual(selectedChildren(form), ["1", "2"]);
  assert.deepEqual(selectedChildren(emptyRelationForm), []);
  assert.equal(toRelationForm({ marriage: { ...marriage, families: [{}, {}] } }).family_id, "3");
  assert.deepEqual(selectFamily(form, { spouse_id: 6, children_ids: [] }, "5"), {
    ...form, family_id: "5", spouse_id: "6", children_ids: "",
  });
  assert.deepEqual(selectFamily(form, undefined, ""), { ...form, family_id: "" });
});

test("kiểm tra điều kiện lưu và giữ nhánh cập nhật khi xóa dữ liệu hôn nhân cũ", () => {
  const validate = (id, fields, details) => validateRelations(id, { ...emptyRelationForm, ...fields }, details, t);
  assert.equal(validate("").message, "manager.accounts.messages.linkPrompt");
  assert.equal(validate("1").message, "manager.accounts.messages.noRelationData");
  assert.equal(validate("1", { children_ids: "2" }).message, "manager.accounts.messages.selectFamilyPrompt");
  const both = validate("1", { parent_mother_id: "3" }, { marriage: { children_ids: [2] } });
  assert.ok(both.hasBloodline && both.shouldSaveMarriage);
  const bloodline = validate("1", { parent_father_id: "8" });
  assert.ok(bloodline.hasBloodline && !bloodline.shouldSaveMarriage);
});

test("tìm cả tên hiển thị và họ tên có dấu tách rời, khoảng trắng thừa", () => {
  const member = { display_name: "Bác  Ba", surname: "Đặng ", middle_name: "Văn", first_name: "Đỗ".normalize("NFD"), gender: 1 };
  for (const search of ["bac ba", "  ĐẶNG\u00a0  VAN do ", "văn đỗ".normalize("NFD")]) {
    assert.deepEqual(filterMembers([member], { search }), [member]);
  }
  assert.deepEqual(filterMembers([member], { search: "dang van do", genderFilter: "2" }), []);
  assert.deepEqual(filterMembers([member], { search: "ba dang" }), []);
});

test("nhập tên tiếng Việt dạng NFD không mất dấu khi lọc ký tự", () => {
  for (const field of ["surname", "middle_name", "first_name"]) {
    assert.equal(accountFieldValue(field, "Đỗ Quyên12".normalize("NFD")), "Đỗ Quyên");
  }
});
