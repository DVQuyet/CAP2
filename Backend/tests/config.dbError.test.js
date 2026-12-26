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

const { redactDbError } = require('../src/config/dbErrorRedact');
const dupError = (message, extra = {}) => Object.assign(new Error(message), {
    code: 'ER_DUP_ENTRY', errno: 1062, sqlState: '23000', sqlMessage: message, sql: 'x', ...extra,
});

test('lỗi trùng khóa: che giá trị bị trùng, giữ tên khóa và mã lỗi', async () => {
    const message = "Duplicate entry 'a@b.vn' for key 'accounts.email'";
    const target = db.guardMethods({ async query() { throw dupError(message); } });
    await assert.rejects(target.query('INSERT INTO accounts (email) VALUES (?)', ['a@b.vn']), (error) => {
        assert.equal(error.message, "Duplicate entry '[đã ẩn]' for key 'accounts.email'");
        assert.equal(error.sqlMessage, error.message);
        assert.deepEqual([error.code, error.errno, error.sqlState], ['ER_DUP_ENTRY', 1062, '23000']);
        assert.equal(error.sql, 'INSERT INTO accounts (email) VALUES (?)');
        assert.doesNotMatch(util.inspect(error), /a@b\.vn/, 'kể cả trong stack');
        assert.doesNotMatch(String(error.stack), /a@b\.vn/);
        return true;
    });
});

test('lỗi trùng khóa: giá trị có dấu nháy, khóa ghép, chữ " for key " nằm trong giá trị, chỉ có errno', () => {
    const cases = [
        ["Duplicate entry 'O'Brien-1' for key 'people.uniq_name_clan'", "people.uniq_name_clan", /O'Brien/],
        ["Duplicate entry '12-abc' for key 'account_clans.uniq_account_clan'", 'account_clans.uniq_account_clan', /12-abc/],
        ["Duplicate entry 'x' for key 'qq7' for key 'accounts.phone'", 'accounts.phone', /qq7|'x'/],
        ["Duplicate entry '' for key 'PRIMARY'", 'PRIMARY', /entry ''/],
    ];
    for (const [message, key, leaked] of cases) {
        const error = redactDbError(dupError(message, { code: undefined }), 'INSERT ?');
        assert.equal(error.message, `Duplicate entry '[đã ẩn]' for key '${key}'`);
        assert.equal(error.sqlMessage, error.message);
        assert.doesNotMatch(util.inspect(error), leaked, message);
    }
});

test('lỗi trùng khóa: câu bị cắt mất tên khóa thì bỏ hết phần sau; chuỗi rất dài không treo', () => {
    assert.equal(redactDbError(dupError("Duplicate entry '0912345678"), 'x').message, "Duplicate entry '[đã ẩn]'");
    const long = redactDbError(dupError(`Duplicate entry '${"' for key ".repeat(200000)}a@b.vn' for key 'k'`), 'x');
    assert.equal(long.message, "Duplicate entry '[đã ẩn]' for key 'k'");
    assert.ok(redactDbError(dupError(`Duplicate entry 'a' for key '${'k'.repeat(5000)}'`), 'x').message.length < 600);
});

test('lỗi khác giữ nguyên câu báo; thiếu sqlMessage, thiếu message, không phải đối tượng: không ném', () => {
    const other = Object.assign(new Error("Table 'gia_pha.x' doesn't exist"), { code: 'ER_NO_SUCH_TABLE', errno: 1146, sql: 'y' });
    const stack = other.stack;
    assert.equal(redactDbError(other, 'SELECT ?').message, "Table 'gia_pha.x' doesn't exist");
    assert.equal(other.stack, stack);
    assert.equal(other.sql, 'SELECT ?');
    const quoted = Object.assign(new Error("Duplicate entry 'a@b.vn' for key 'k'"), { code: 'ER_SIGNAL_EXCEPTION' });
    assert.match(redactDbError(quoted, 'x').message, /a@b\.vn/, 'chỉ xử lý khi đúng mã trùng khóa');

    const bare = Object.assign(new Error("Duplicate entry 'a@b.vn' for key 'accounts.email'"), { code: 'ER_DUP_ENTRY' });
    assert.equal(redactDbError(bare, 'x').message, "Duplicate entry '[đã ẩn]' for key 'accounts.email'");
    assert.equal('sqlMessage' in bare, false);
    assert.equal('sql' in bare, false);
    const plain = redactDbError({ code: 'ER_DUP_ENTRY', sqlMessage: "Duplicate entry 'a' for key 'k'" }, 'x');
    assert.deepEqual(plain, { code: 'ER_DUP_ENTRY', sqlMessage: "Duplicate entry '[đã ẩn]' for key 'k'" });
    assert.equal(redactDbError(dupError('Duplicate entry'), 'x').message, 'Duplicate entry');
    for (const value of [null, undefined, 'lỗi', 5]) assert.equal(redactDbError(value, 'x'), value);
});
