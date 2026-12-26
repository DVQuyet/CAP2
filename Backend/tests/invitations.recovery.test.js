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
