// Giới hạn ở bước kiểm dữ liệu không được rộng hơn cột trong database/schema/init.sql:
// DB báo "Data too long" thì người dùng chỉ thấy lỗi 500 chung chung.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const schemas = require('../src/shared/validation/schemas');
const fund = require('../src/modules/fund/fund.controller');

const init = fs.readFileSync(path.resolve(__dirname, '../../database/schema/init.sql'), 'utf8');
const columnType = (table, column) => {
    const body = init.split(`CREATE TABLE IF NOT EXISTS \`${table}\``)[1].split(/\n\)/)[0];
    return new RegExp(`\`${column}\` (\\w+(?:\\(\\d+\\))?)`).exec(body)[1].toLowerCase();
};

function errorOf(schema, body) {
    const res = mockRes();
    let passed = false;
    schema({ body, params: { id: 3 } }, res, () => { passed = true; });
    return passed ? null : res.body.errors[0];
}

const register = { clan_name: 'Họ Đỗ', chief_account_id: 1 };
const registerWithManager = { clan_name: 'Họ Đỗ', email: 'a@example.test', password: 'Mat-khau-123', display_name: 'Đỗ An' };
const VARCHARS = [
    ['posts', 'description', schemas.postCreate, 'description', {}],
    ['posts', 'description', schemas.postUpdate, 'description', {}],
    ['clans', 'clan_name', schemas.updateClanInfo, 'clan_name', {}],
    ['clans', 'clan_name', schemas.registerClan, 'clan_name', register],
    ['clans', 'clan_name', schemas.registerClanWithManager, 'clan_name', registerWithManager],
    ['people', 'phone', schemas.createPerson, 'phone', {}],
    ['people', 'phone', schemas.updatePerson, 'phone', {}],
    ['people', 'phone', schemas.updateMyProfile, 'phone', {}],
    ['event_costs', 'category', schemas.fundExpense, 'category', { amount: 1, note: 'Hoa' }],
    ['event_costs', 'method', schemas.fundExpense, 'method', { amount: 1, note: 'Hoa' }],
];

test('trường VARCHAR nhận đúng độ dài của cột, dài hơn một ký tự thì báo trường nào quá dài', () => {
    for (const [table, column, schema, field, rest] of VARCHARS) {
        const size = Number(/varchar\((\d+)\)/.exec(columnType(table, column))[1]);
        assert.equal(errorOf(schema, { ...rest, [field]: 'ễ'.repeat(size) }), null, `${table}.${column}`);
        const error = errorOf(schema, { ...rest, [field]: 'ễ'.repeat(size + 1) });
        assert.equal(error?.field, field, `${table}.${column}`);
        assert.match(error.message, new RegExp(`tối đa ${size} ký tự`));
    }
});

test('trường TEXT tính theo byte: chữ có dấu quá 65.535 byte bị từ chối', () => {
    for (const [table, column, schema, field, rest] of [
        ['posts', 'content', schemas.postCreate, 'content', {}],
        ['posts', 'content', schemas.postUpdate, 'content', {}],
        ['clans', 'history', schemas.updateClanInfo, 'history', { clan_name: 'Họ Đỗ' }],
        ['people', 'pending_avatar_url', schemas.updateMyProfile, 'avatar_url', {}],
    ]) {
        assert.equal(columnType(table, column), 'text');
        assert.equal(errorOf(schema, { ...rest, [field]: 'ễ'.repeat(21845) }), null); // 3 byte mỗi chữ
        assert.equal(errorOf(schema, { ...rest, [field]: 'ễ'.repeat(21846) })?.field, field);
    }
});

test('bỏ trống tên dòng họ vẫn nhận câu nhắc riêng', () => {
    assert.equal(errorOf(schemas.registerClan, { ...register, clan_name: ' ' }).message, 'Thiếu tên dòng họ (clan_name)');
});

test('khoản chi: thiếu nội dung bị từ chối; nội dung dài thì tên khoản chi được cắt, ghi chú giữ nguyên', async () => {
    assert.equal(errorOf(schemas.fundExpense, { amount: 1 })?.field, 'note');
    const note = 'Đ'.repeat(600);
    assert.equal(errorOf(schemas.fundExpense, { amount: 1, note }), null);

    const mock = createMockDb((sql) => {
        if (/SELECT p\.clan_id FROM accounts/.test(sql)) return [[{ clan_id: 7 }]];
        if (/INFORMATION_SCHEMA/.test(sql)) {
            return [['recipient_person_id', 'recipient_note', 'paid_to_manager', 'status', 'method', 'evidence_media_id', 'target_goal']
                .map((name) => ({ COLUMN_NAME: name }))];
        }
        return [{ insertId: 2 }];
    });
    const res = mockRes();
    await fund.addExpense({ user: { id: 8, role_id: 2 }, body: { amount: 500, note } }, res);
    assert.equal(res.statusCode, 200);
    const [{ sql, params }] = mock.find(/INSERT INTO event_costs/);
    const columns = /\(([^)]+)\)/.exec(sql)[1].split(',').map((name) => name.trim());
    assert.equal(params[columns.indexOf('item_name')], 'Đ'.repeat(255));
    assert.equal(params[columns.indexOf('note')], note);
});
