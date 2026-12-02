import test from "node:test";
import assert from "node:assert/strict";
import { canAddTreeRelation } from "../src/features/tree/model/relationPermissions.js";

test("chỉ quyền sửa toàn cây mới được thêm quan hệ trên thẻ có thể sửa", () => {
  assert.equal(canAddTreeRelation(true, true), true);
  assert.equal(canAddTreeRelation(false, true), false);
  assert.equal(canAddTreeRelation(true, false), false);
  assert.equal(canAddTreeRelation(false, false), false);
  assert.equal(canAddTreeRelation(undefined, true), false);
});
