// Khu duyệt kỷ niệm: kiểm schema một lần mỗi tiến trình; lần lỗi không được ghi nhận là đã xong.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb } = require('./helpers.mockDb');
const { ensureFamilyMemoriesSchemaForManager } = require('../src/modules/manager/memoryModeration.service');

test('ensureFamilyMemoriesSchemaForManager: lỗi thì thử lại, xong thì không chạy lại', async () => {
    createMockDb((sql) => { if (sql.startsWith('SHOW COLUMNS')) throw new Error('mất kết nối'); });
    await assert.rejects(ensureFamilyMemoriesSchemaForManager(), /mất kết nối/);

    const mock = createMockDb((sql) => {
        if (sql.startsWith('SHOW COLUMNS')) return [[{ Field: 'visibility' }, { Field: 'scheduled_publish_at' }]];
    });
    await ensureFamilyMemoriesSchemaForManager();
    assert.equal(mock.calls.length, 3);
    await ensureFamilyMemoriesSchemaForManager();
    assert.equal(mock.calls.length, 3);
});
