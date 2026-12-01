import test from "node:test";
import assert from "node:assert/strict";
import { canModifyPost } from "../src/features/posts/model/postPermissions.js";
import { canModifyMemory } from "../src/features/time-capsule/model/memoryPermissions.js";

const actor = (roleId, clanId = 5) => ({ accountId: 4, roleId, clanId });

test("bài viết thiếu vai trò hoặc thiếu chủ sở hữu mặc định ẩn thao tác", () => {
  assert.equal(canModifyPost(actor(0), { author_id: 4 }), false);
  assert.equal(canModifyPost(actor(3), {}), false);
  assert.equal(canModifyPost(actor(3), { author_id: "4" }), true);
});

test("quản lý chỉ được sửa nội dung trong dòng họ của mình", () => {
  assert.equal(canModifyPost(actor(2), {}), true);
  assert.equal(canModifyPost(actor(2, null), {}), false);
  assert.equal(canModifyPost(actor(2), { clan_id: 8 }), false);
  assert.equal(canModifyMemory(actor(2), { clan_id: "5" }), true);
  assert.equal(canModifyMemory(actor(2), { clan_id: 8 }), false);
});

test("kỷ niệm cho phép chủ sở hữu và admin ngay cả khi khác dòng họ", () => {
  assert.equal(canModifyMemory(actor(1), { clan_id: 8 }), true);
  assert.equal(canModifyMemory(actor(3), { clan_id: 8, author_account_id: 4 }), true);
  assert.equal(canModifyMemory(actor(3), { clan_id: 5, author_account_id: 6 }), false);
  assert.equal(canModifyMemory(null, { author_account_id: null }), false);
});
