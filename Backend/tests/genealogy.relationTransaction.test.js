const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb } = require('./helpers.mockDb');
const { withRelationTransaction } = require('../src/modules/genealogy/relationCommand.service');

// TiDB đọc theo ảnh chụp lúc BEGIN: không đặt READ COMMITTED thì chờ khóa dòng họ xong vẫn đọc dữ liệu cũ.
test('transaction quan hệ đặt READ COMMITTED trước khi mở, để đọc sau khóa thấy dữ liệu mới', async () => {
    const mock = createMockDb(() => [[]]);
    await withRelationTransaction(null, conn => conn.query('SELECT 1'));
    assert.deepEqual(mock.calls.map(call => call.sql),
        ['SET TRANSACTION ISOLATION LEVEL READ COMMITTED', 'BEGIN', 'SELECT 1', 'COMMIT']);
});

test('dùng lại kết nối đang trong transaction thì không mở hay đổi mức cô lập', async () => {
    const mock = createMockDb(() => [[]]);
    const conn = { query: async sql => mock.calls.push({ sql }) };
    await withRelationTransaction(conn, given => given.query('SELECT 1'));
    assert.deepEqual(mock.calls.map(call => call.sql), ['SELECT 1']);
});
