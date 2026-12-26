const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const { getPendingMemories } = require('../src/modules/manager/moderation.controller');

for (const [stored, expected] of [
    ['2026-12-26 00:05:00', '2026-12-26T00:05:00+07:00'],
    [null, null],
]) {
    test(`kỷ niệm chờ duyệt trả scheduled_publish_at = ${expected}`, async () => {
        const state = seedTwoClans(createSqliteDb());
        state.insert('family_memories', {
            id: 6, clan_id: 3, author_account_id: 12, title: 'Kỷ niệm',
            status: 'pending', scheduled_publish_at: stored,
        });

        const res = await call(state, getPendingMemories, 20);
        assert.equal(res.statusCode, 200, JSON.stringify(res.body));
        const [memory] = res.body.memories;
        assert.equal(memory.scheduled_publish_at, expected);
        assert.equal('scheduled_publish_vn' in memory, false);
    });
}
