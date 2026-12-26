// Cấp khóa sửa cây cho nhiều người: hỏng ở một người thì không ai được cấp và không ai mất khóa cũ.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const fs = require('fs');
const path = require('path');
const manager = require('../src/modules/manager/member.controller');
const treeEdit = require('../src/shared/utils/treeEditPermissions');

function fixture(failFor) {
    return createMockDb((sql, params) => {
        if (/INFORMATION_SCHEMA/.test(sql)) return [[{ COLUMN_NAME: 'raw_key' }]];
        if (/^SELECT p.clan_id FROM accounts/.test(sql)) return [[{ clan_id: 7 }]];
        if (/FROM accounts a INNER JOIN people p/.test(sql)) {
            return [params.map((id) => ({ account_id: id, person_id: id + 10, clan_id: 7, role_id: 3, status: 'active', display_name: 'An' }))];
        }
        if (/^INSERT INTO member_tree_edit_keys/.test(sql) && params[0] === failFor) throw new Error('mất kết nối');
        return [[]];
    });
}

async function issue() {
    const res = mockRes();
    await manager.createTemporaryTreeEditKey({ user: { id: 4, role_id: 2 }, body: { member_account_ids: [8, 9] } }, res);
    return res;
}

test('lỗi khi cấp cho người thứ hai thì hoàn tác cả khóa của người thứ nhất', async (t) => {
    t.mock.method(console, 'error', () => {});
    const mock = fixture(9);
    assert.equal((await issue()).statusCode, 500);
    const steps = mock.find(/^(BEGIN|COMMIT|ROLLBACK|DELETE|INSERT)/).map((call) => call.sql.split(' ')[0]);
    assert.deepEqual(steps, ['BEGIN', 'DELETE', 'INSERT', 'DELETE', 'INSERT', 'ROLLBACK']);
});

test('cấp đủ cho mọi người trong một transaction', async () => {
    const mock = fixture();
    const res = await issue();
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.equal(res.body.created_count, 2);
    assert.equal(mock.find(/^BEGIN$/).length, 1);
    assert.equal(mock.find(/^COMMIT$/).length, 1);
});

const noTable = () => Object.assign(new Error("Table 'test.member_tree_edit_keys' doesn't exist"), { code: 'ER_NO_SUCH_TABLE' });

test('cấp, kiểm và xem khóa không gửi câu CREATE/ALTER nào', async () => {
    const mock = fixture();
    assert.equal((await issue()).statusCode, 200);
    assert.equal(await treeEdit.getActiveTreeEditSession(8), null);
    assert.equal(await treeEdit.getTreeEditSessionForAccount(8, 'GPEK-AB'), null);
    const res = mockRes();
    await manager.getActiveTreeEditKeys({ user: { id: 4, role_id: 2 }, params: {}, query: {} }, res);
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.equal(mock.find(/^SELECT .*FROM member_tree_edit_keys/).length, 3);
    assert.deepEqual(mock.find(/^(CREATE|ALTER|SHOW COLUMNS)/i).map((call) => call.sql), []);
    assert.equal(mock.find(/INFORMATION_SCHEMA/i).length, 0);
});

test('DB chưa có bảng khóa: kiểm khóa trả "không có khóa", danh sách trống; cấp khóa vẫn báo lỗi', async (t) => {
    t.mock.method(console, 'error', () => {});
    fixture();
    const answer = require('../src/config/db').query;
    createMockDb((sql, params) => {
        if (/member_tree_edit_keys/.test(sql)) throw noTable();
        return answer(sql, params);
    });
    assert.equal(await treeEdit.getActiveTreeEditSession(8), null);
    assert.equal(await treeEdit.getTreeEditSessionForAccount(8, 'GPEK-AB'), null);
    const res = mockRes();
    await manager.getActiveTreeEditKeys({ user: { id: 4, role_id: 2 }, params: {}, query: {} }, res);
    assert.deepEqual([res.statusCode, res.body.keys], [200, []]);
    assert.equal((await issue()).statusCode, 500);
});

test('lỗi khác ở câu đọc khóa vẫn ném lên, không coi là "không có khóa"', async () => {
    createMockDb((sql) => {
        if (/FROM member_tree_edit_keys/.test(sql)) throw Object.assign(new Error('mất kết nối'), { code: 'ECONNRESET' });
        return [[]];
    });
    await assert.rejects(treeEdit.getActiveTreeEditSession(8), /mất kết nối/);
});

test('migration tạo bảng khóa sửa cây và thêm raw_key khi thiếu, khớp database/schema', () => {
    const root = path.join(__dirname, '..', '..', 'database');
    const { splitSqlStatements, BASELINE } = require('../scripts/sqlFiles');
    const name = '2026_12_27_member_tree_edit_keys.sql';
    const statements = splitSqlStatements(fs.readFileSync(path.join(root, 'migrations', name), 'utf8'));
    const create = statements.find((sql) => /^CREATE TABLE IF NOT EXISTS `member_tree_edit_keys`/.test(sql));
    const base = splitSqlStatements(fs.readFileSync(path.join(root, 'schema', '03_modules.sql'), 'utf8'))
        .find((sql) => /^CREATE TABLE IF NOT EXISTS `member_tree_edit_keys`/.test(sql));
    assert.ok(name > BASELINE);
    assert.equal(create.replace(/\r\n/g, '\n'), base.replace(/\r\n/g, '\n'));
    assert.ok(statements.some((sql) => /INFORMATION_SCHEMA\.COLUMNS.*'member_tree_edit_keys'.*'raw_key'/.test(sql)));
    assert.ok(statements.some((sql) => /IF\(@has = 0, 'ALTER TABLE member_tree_edit_keys ADD COLUMN raw_key VARCHAR\(80\) NULL/.test(sql)));
    assert.deepEqual(statements.filter((sql) => /^(DROP|DELETE|UPDATE|TRUNCATE|INSERT)\b/i.test(sql)), []);
    const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'shared', 'utils', 'treeEditPermissions.js'), 'utf8');
    assert.doesNotMatch(source, /CREATE TABLE|ALTER TABLE/);
});
