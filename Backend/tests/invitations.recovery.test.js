process.env.JWT_SECRET = 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const { hashInviteToken } = require('../src/modules/invitations/invitation.service');
const { acceptInvitation, verifyInvitation } = require('../src/modules/invitations/invitation.controller');
const { getTreeRevision } = require('../src/modules/genealogy/treeRevision');

const password = 'Matkhau4789!';
const first = 'a'.repeat(40);
const duplicate = 'b'.repeat(40);
const revisions = () => [getTreeRevision(3), getTreeRevision(7)];

function fixture(t) {
    const state = seedTwoClans(createSqliteDb());
    t.after(() => state.sqlite.close());
    state.sqlite.exec("UPDATE accounts SET status = 'pending' WHERE id IN (12, 13, 70)");
    for (const clan_id of [3, 7]) state.insert('subscriptions', { clan_id, plan_id: 1, status: 'active' });
    const invite = (token, id, clan_id) => state.insert('invitations', {
        email: `tk${id}@example.test`, token_hash: hashInviteToken(token), clan_id,
        status: 'pending', expires_at: '2099-01-01 00:00:00',
    });
    invite(first, 12, 3);
    invite(duplicate, 12, 3);
    const events = [];
    const accept = token => call(state, acceptInvitation, null, {
        body: { token, password, confirm_password: password }, events,
    });
    const snapshot = () => ({
        accounts: state.all('SELECT * FROM accounts ORDER BY id'),
        links: state.all('SELECT * FROM account_clans ORDER BY id'),
        invitations: state.all('SELECT * FROM invitations ORDER BY id'),
        revisions: revisions(),
        events: events.slice(),
    });
    return { state, invite, events, accept, snapshot };
}

test('ký phiên thất bại giữ nguyên tài khoản và hai link để có thể nhận lại', async t => {
    t.mock.method(console, 'error', () => {});
    const { state, accept, snapshot, events } = fixture(t);
    const before = snapshot();
    const sign = t.mock.method(jwt, 'sign', () => { throw new Error('fixture'); });
    const failed = await accept(first);
    assert.equal(sign.mock.callCount(), 1);
    sign.mock.restore();
    assert.equal(failed.statusCode, 500);
    assert.equal(failed.body.token, undefined);
    assert.deepEqual(snapshot(), before);
    for (const token of [first, duplicate]) {
        const checked = await call(state, verifyInvitation, null, { query: { token } });
        assert.equal(checked.statusCode, 200);
    }

    const retry = await accept(first);
    assert.equal(retry.statusCode, 200);
    assert.equal(jwt.verify(retry.body.token, process.env.JWT_SECRET).id, 12);
    const saved = snapshot();
    assert.deepEqual(saved.invitations.map(row => row.status), ['accepted', 'revoked']);
    assert.deepEqual(events.map(e => e.room), ['clan_3']);
    assert.equal(events[0].data.previous_revision, before.revisions[0]);
    assert.equal(events[0].data.revision, saved.revisions[0]);
    assert.equal(saved.revisions[1], before.revisions[1]);
    for (const token of [first, duplicate]) assert.equal((await accept(token)).statusCode, 409);
    assert.deepEqual(snapshot(), saved);
});

test('lỗi commit giữa ba lượt kích hoạt: thử lại nối đúng phiên bản từng họ', async t => {
    t.mock.method(console, 'error', () => {});
    const { invite, accept, events, snapshot } = fixture(t);
    const second = 'c'.repeat(40);
    const third = 'd'.repeat(40);
    invite(second, 13, 3);
    invite(third, 70, 7);
    const before = revisions();
    const initial = await accept(first);
    assert.equal(initial.statusCode, 200);
    const saved = snapshot();
    assert.deepEqual(saved.invitations.map(i => i.status), ['accepted', 'revoked', 'pending', 'pending']);

    const db = require('../src/config/db');
    const connection = await db.getConnection();
    const get = t.mock.method(db, 'getConnection', async () => connection);
    const commit = t.mock.method(connection, 'commit', async () => { throw new Error('fixture'); });
    const failed = await accept(second);
    get.mock.restore();
    assert.equal(commit.mock.callCount(), 1);
    assert.equal(failed.statusCode, 500);
    assert.equal(failed.body.token, undefined);
    assert.deepEqual(snapshot(), saved);

    const other = await accept(third);
    assert.equal(other.statusCode, 200);
    assert.equal(getTreeRevision(3), saved.revisions[0]);
    const retry = await accept(second);
    assert.equal(retry.statusCode, 200);
    const results = [initial, other, retry].map(res => jwt.verify(res.body.token, process.env.JWT_SECRET));
    assert.deepEqual(results.map(row => [row.id, row.person_id, row.invite_clan_id]),
        [[12, 112, 3], [70, 170, 7], [13, 113, 3]]);

    const after = snapshot();
    assert.deepEqual(after.invitations.map(i => i.status), ['accepted', 'revoked', 'accepted', 'accepted']);
    assert.deepEqual(events.map(e => [e.room, e.data.previous_revision, e.data.revision]), [
        ['clan_3', before[0], saved.revisions[0]],
        ['clan_7', before[1], after.revisions[1]],
        ['clan_3', saved.revisions[0], after.revisions[0]],
    ]);
    assert.notEqual(after.revisions[0], saved.revisions[0]);
    assert.notEqual(after.revisions[1], before[1]);
    for (const token of [third, second, first, duplicate]) assert.equal((await accept(token)).statusCode, 409);
    assert.deepEqual(snapshot(), after);
});
