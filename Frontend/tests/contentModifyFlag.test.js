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
