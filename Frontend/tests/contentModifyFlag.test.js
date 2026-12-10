import test from 'node:test';
import assert from 'node:assert/strict';
import { canModifyPost } from '../src/features/posts/model/postPermissions.js';
import { canModifyMemory } from '../src/features/time-capsule/model/memoryPermissions.js';

test('cờ từ API quyết định kể cả khi chưa tải hồ sơ hoặc hồ sơ là admin', () => {
  for (const check of [canModifyPost, canModifyMemory]) {
    assert.equal(check(null, { can_modify: true }), true);
    assert.equal(check({ accountId: 4, roleId: 1 }, { can_modify: false }), false);
  }
});

test('chưa biết tài khoản, vai trò dự phòng 0 hoặc cờ không phải boolean thì ẩn nút', () => {
  for (const check of [canModifyPost, canModifyMemory]) {
    assert.equal(check(null, { author_id: 4, author_account_id: 4, clan_id: 5 }), false);
    assert.equal(check(null, { can_modify: null, clan_id: 5 }), false);
    assert.equal(check({ accountId: 4, roleId: 0, clanId: 5 }, { can_modify: 'true', clan_id: 5 }), false);
  }
});
