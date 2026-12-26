import test from "node:test";
import assert from "node:assert/strict";
import { canModifyClanContent } from "../src/shared/utils/clanContentPermissions.js";

test("thiếu tài khoản hợp lệ hoặc vai trò thì từ chối cả khi id khớp tác giả", () => {
  for (const accountId of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(canModifyClanContent({ accountId, roleId: 1 }, accountId, 5), false);
  }
  assert.equal(canModifyClanContent({ accountId: 4 }, 4, 5), false);
  assert.equal(canModifyClanContent(null, null, null), false);
});

test("quyền quản lý cần cùng dòng họ xác định, hai id trống không được coi là trùng", () => {
  const manager = { accountId: "4", roleId: "2", clanId: "5" };
  assert.equal(canModifyClanContent(manager, 7, 5), true);
  assert.equal(canModifyClanContent(manager, 7, 8), false);
  assert.equal(canModifyClanContent({ ...manager, clanId: null }, 7, null), false);
});

test("thành viên sửa nội dung của mình, quản trị viên có thể sửa nội dung khác dòng họ", () => {
  const member = { accountId: 4, roleId: 3, clanId: 5 };
  assert.equal(canModifyClanContent(member, "4", 8), true);
  assert.equal(canModifyClanContent(member, 7, 5), false);
  assert.equal(canModifyClanContent({ ...member, roleId: 1 }, 7, 8), true);
});
