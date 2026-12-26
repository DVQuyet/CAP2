process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const mail = require('../src/shared/utils/email');
const { createInvitation, listInvitations } = require('../src/modules/invitations/invitation.controller');

const email = 'moi@example.test';
const pending = { email, clan_id: 3, status: 'pending', expires_at: '2099-01-01 00:00:00' };

test('mời lại và quét hạn không thu hồi hay đánh dấu hết hạn lời mời đã có ngày nhận', async t => {
    const state = seedTwoClans(createSqliteDb());
    t.after(() => state.sqlite.close());
    t.mock.method(mail, 'isSmtpConfigured', () => true);
    t.mock.method(mail, 'sendMail', async () => {});
    const used = { ...pending, accepted_at: '2020-01-01 00:00:00' };
    state.insert('invitations', used, { ...used, expires_at: '2021-01-01 00:00:00' },
        { ...used, status: 'expired' }, { ...used, clan_id: 7 }, pending);
    const created = await call(state, createInvitation, 20, { body: { email, role: 'member' } });
    assert.equal(created.statusCode, 201);
    const result = await call(state, listInvitations, 20);
    assert.equal(result.statusCode, 200);
    const statuses = Object.fromEntries(result.body.invitations.map(row => [row.id, row.status]));
    assert.deepEqual(statuses, { 1: 'accepted', 2: 'accepted', 3: 'accepted', 5: 'revoked', 6: 'pending' });
    assert.deepEqual(state.all('SELECT status FROM invitations WHERE id IN (1, 2) ORDER BY id'),
        [{ status: 'pending' }, { status: 'pending' }]);
});

test('mời lại thu hồi cả email cũ có khoảng trắng, không ảnh hưởng họ khác hay email khác', async t => {
    const state = seedTwoClans(createSqliteDb());
    t.after(() => state.sqlite.close());
    t.mock.method(mail, 'isSmtpConfigured', () => true);
    t.mock.method(mail, 'sendMail', async () => {});
    const old = { ...pending, email: '  MOI@example.test ' };
    state.insert('invitations', old, { ...old, clan_id: 7 }, { ...pending, email: 'khac@example.test' });
    const res = await call(state, createInvitation, 20, { body: { email, role: 'member' } });
    assert.equal(res.statusCode, 201);
    assert.deepEqual(state.all('SELECT status FROM invitations ORDER BY id').map(row => row.status),
        ['revoked', 'pending', 'pending', 'pending']);
});

test('danh sách tính lại hạn sau khi đọc, giữ nguyên lời mời đã nhận hoặc thu hồi', async t => {
    const state = seedTwoClans(createSqliteDb());
    t.after(() => state.sqlite.close());
    const deadline = new Date('2030-01-01T12:00:00').getTime();
    t.mock.timers.enable({ apis: ['Date'], now: deadline - 1000 });
    const due = { ...pending, expires_at: '2030-01-01 12:00:00' };
    state.insert('invitations', due, { ...due, status: 'revoked' },
        { ...due, accepted_at: '2029-01-01 12:00:00' }, pending);
    state.before = sql => {
        if (/FROM invitations i /.test(sql)) t.mock.timers.setTime(deadline);
    };
    const result = await call(state, listInvitations, 20);
    assert.equal(result.statusCode, 200);
    assert.equal(Date.now(), deadline);
    const statuses = Object.fromEntries(result.body.invitations.map(row => [row.id, row.status]));
    assert.deepEqual(statuses, { 1: 'expired', 2: 'revoked', 3: 'accepted', 4: 'pending' });
});

test('mời lại cùng giây: link mới nhất đứng đầu và không bị loại khỏi 100 kết quả', async t => {
    const state = seedTwoClans(createSqliteDb());
    t.after(() => state.sqlite.close());
    const row = { ...pending, created_at: '2026-01-01 00:00:00' };
    state.insert('invitations', ...Array.from({ length: 100 }, () => ({ ...row, status: 'revoked' })), row);
    const result = await call(state, listInvitations, 20);
    assert.equal(result.statusCode, 200);
    const { invitations } = result.body;
    assert.equal(invitations.length, 100);
    assert.equal(invitations[0].id, 101);
    assert.equal(invitations[0].status, 'pending');
    assert.equal(invitations.at(-1).id, 2);
});
