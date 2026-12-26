import test from "node:test";
import assert from "node:assert/strict";
import { asArray, isAssignableMember } from "../src/features/events-tasks/model/taskMembers.js";

const member = { account_id: "4", role_id: "3", status: "active", is_living: 1 };

test("chỉ giao việc cho thành viên có tài khoản hoạt động", () => {
  assert.equal(isAssignableMember(member), true);
  for (const invalid of [null, { ...member, account_id: 0 }, { ...member, role_id: 2 }, { ...member, status: "inactive" }]) {
    assert.equal(isAssignableMember(invalid), false);
  }
  assert.deepEqual(asArray(null), []);
});

test("ngày mất chặn giao việc cả khi cờ còn sống chưa được cập nhật", () => {
  for (const key of ["death_date", "deathDate", "date_of_death"]) {
    assert.equal(isAssignableMember({ ...member, [key]: "2025-07-04" }), false, key);
  }
});

test("nhận trạng thái đã mất trong dữ liệu cũ, kể cả chữ hoa và khoảng trắng", () => {
  for (const status of [{ is_living: "0" }, { lifeStatus: " ĐÃ MẤT " }, { member_status: "deceased" }]) {
    assert.equal(isAssignableMember({ ...member, ...status }), false);
  }
  assert.equal(isAssignableMember({ ...member, is_living: null, isLiving: false }), false);
});
