import test from "node:test";
import assert from "node:assert/strict";
import { initialForm, prepareCompleteProfile } from "../src/features/auth/model/completeProfile.js";

// Dữ liệu hồ sơ từ authLeaveLate.test.js, ngày từ dateFormatInput.test.js.
const profile = { ...initialForm, full_name: "Đinh An", gender: "male" };

test("ngày sinh chưa đủ hoặc không tồn tại trả lỗi tại ô ngày và không tạo dữ liệu gửi", () => {
  for (const birth_date of ["29", "29/0", "29/02", "29/02/2023"]) {
    const result = prepareCompleteProfile({ ...profile, birth_date });
    assert.equal(result.birthDateErrorKey, "auth.register.errors.birthDateRequired");
    assert.equal(result.payload, undefined);
  }
});

test("ngày sinh để trống vẫn gửi null, ngày hợp lệ gửi theo ISO", () => {
  assert.deepEqual(prepareCompleteProfile(profile).payload, { ...profile, birth_date: null });
  const result = prepareCompleteProfile({ ...profile, birth_date: "29/02/2024" });
  assert.deepEqual(result.payload, { ...profile, birth_date: "2024-02-29" });
});

test("vẫn kiểm tra họ tên và giới tính trước khi gửi", () => {
  assert.equal(prepareCompleteProfile(initialForm).errorKey, "auth.completeProfile.nameRequired");
  assert.equal(prepareCompleteProfile({ ...profile, gender: "" }).errorKey, "auth.completeProfile.genderRequired");
});
