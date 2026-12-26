require('./setup.env');
const test = require('node:test');
const assert = require('node:assert/strict');
const util = require('node:util');
const db = require('../src/config/db');

const failing = (filled) => db.guardMethods({
    async query() {
        throw Object.assign(new Error('Unknown column'), { code: 'ER_BAD_FIELD_ERROR', sql: filled });
    },
    async execute(sql, params) { return [[{ sql, params }]]; },
});

test('lỗi DB giữ mã lỗi và câu mẫu nhưng không mang giá trị đã ghép', async () => {
    const template = 'UPDATE accounts SET password = ? WHERE email = ?';
    const target = failing("UPDATE accounts SET password = 'MA-BAM' WHERE email = 'a@vd.vn'");
    for (const sql of [template, { sql: template, timeout: 1000 }]) {
        await assert.rejects(target.query(sql, ['MA-BAM', 'a@vd.vn']), (error) => {
            assert.equal(error.code, 'ER_BAD_FIELD_ERROR');
            assert.equal(error.sql, template);
            assert.doesNotMatch(util.inspect(error), /MA-BAM|a@vd\.vn/);
            return true;
        });
    }
});

test('câu mẫu dài được cắt bớt, truy vấn chạy đúng thì kết quả giữ nguyên', async () => {
    const target = failing('x');
    await assert.rejects(target.query('a'.repeat(5000)), (error) => error.sql.length === 500);
    assert.deepEqual(await target.execute('SELECT ?', [1]), [[{ sql: 'SELECT ?', params: [1] }]]);
});
