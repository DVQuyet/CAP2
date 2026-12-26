// Kiểm schema kỷ niệm chỉ chạy một lần mỗi tiến trình; lần lỗi không được ghi nhận là đã xong.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb } = require('./helpers.mockDb');
const { ensureFamilyMemoriesSchema } = require('../src/modules/member/memberMemory.helpers');

test('ensureFamilyMemoriesSchema: lỗi thì thử lại, xong thì không chạy lại', async () => {
    createMockDb((sql) => { if (sql.startsWith('SHOW COLUMNS')) throw new Error('mất kết nối'); });
    await assert.rejects(ensureFamilyMemoriesSchema(), /mất kết nối/);

    const mock = createMockDb((sql) => {
        if (sql.startsWith('SHOW COLUMNS')) return [[{ Field: 'visibility' }, { Field: 'scheduled_publish_at' }]];
    });
    await ensureFamilyMemoriesSchema();
    assert.equal(mock.calls.length, 3);
    await ensureFamilyMemoriesSchema();
    assert.equal(mock.calls.length, 3);
});
