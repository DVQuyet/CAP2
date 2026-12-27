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

function interruptMembership(state, onInsert) {
    state.sqlite.exec('DELETE FROM account_clans WHERE account_id = 12');
    state.before = sql => {
        if (/^INSERT INTO account_clans/.test(sql)) {
            onInsert?.();
            throw Object.assign(new Error('fixture'), { code: 'ER_BAD_NULL_ERROR' });
        }
    };
}

test('đã có hồ sơ: lỗi ghi liên kết phải giữ lời mời, nhận lại chỉ gắn đúng họ', async t => {
    t.mock.method(console, 'error', () => {});
    const { state, invite, accept, events, snapshot } = fixture(t);
    const elsewhere = 'e'.repeat(40);
    invite(elsewhere, 12, 7);
    interruptMembership(state);
    const before = snapshot();
    const failed = await accept(first);
    assert.equal(failed.statusCode, 500);
    assert.equal(failed.body.token, undefined);
    assert.deepEqual(snapshot(), before);

    state.before = null;
    assert.equal((await accept(elsewhere)).statusCode, 409);
    assert.deepEqual(snapshot(), before);
    assert.equal((await accept(duplicate)).statusCode, 200);
    const saved = snapshot();
    assert.deepEqual(saved.invitations.map(i => i.status), ['revoked', 'accepted', 'pending']);
    assert.deepEqual(saved.links.filter(l => l.account_id === 12).map(l => [l.clan_id, l.person_id]), [[3, 112]]);
    assert.deepEqual(events.map(e => e.room), ['clan_3']);
    assert.equal((await accept(elsewhere)).statusCode, 409);
    assert.deepEqual(snapshot(), saved);
});

for (const method of ['Google', 'mật khẩu']) {
    for (const conflict of [false, true]) {
        test(`${method}: ${conflict ? 'hồ sơ còn gắn tài khoản khác' : 'ghi liên kết bị bỏ qua'} không được chốt lời mời`, async t => {
            const { state, accept, snapshot, events } = fixture(t);
            const social = method === 'Google' && googleLogin(state);
            // UNIQUE(person_id) có thể khiến UPSERT sửa hàng của tài khoản khác.
            state.sqlite.exec(conflict ? `
                UPDATE account_clans SET account_id = 70, status = 'pending' WHERE person_id = 112;
            ` : `
                DELETE FROM account_clans WHERE person_id = 112;
                CREATE TRIGGER skip_link BEFORE INSERT ON account_clans BEGIN SELECT RAISE(IGNORE); END;
            `);
            const before = snapshot();
            if (social) {
                await assert.rejects(social(), { code: 'INVITATION_LINK_FAILED' });
                assert.deepEqual(state.all('SELECT * FROM user_auth_providers'), []);
            } else {
                t.mock.method(console, 'error', () => {});
                const failed = await accept(first);
                assert.equal(failed.statusCode, 500);
                assert.equal(failed.body.token, undefined);
            }
            assert.deepEqual(snapshot(), before);
            state.sqlite.exec(conflict ? 'DELETE FROM account_clans WHERE person_id = 112' : 'DROP TRIGGER skip_link');
            const retry = await accept(duplicate);
            assert.equal(retry.statusCode, 200);
            assert.equal(retry.body.user.id, 12);
            assert.deepEqual(state.all('SELECT account_id, clan_id, status FROM account_clans WHERE person_id = 112'),
                [{ account_id: 12, clan_id: 3, status: 'active' }]);
            const saved = snapshot();
            assert.deepEqual(events.map(e => [e.room, e.data.previous_revision, e.data.revision]),
                [['clan_3', before.revisions[0], saved.revisions[0]]]);
            assert.equal(saved.revisions[1], before.revisions[1]);
            for (const token of [first, duplicate]) assert.equal((await accept(token)).statusCode, 409);
            assert.deepEqual(snapshot(), saved);
        });
    }
}

function googleLogin(state) {
    const { handleSocialLogin } = require('../src/modules/auth/socialAuth.service');
    state.sqlite.exec(`CREATE TABLE user_auth_providers (user_id INT, provider TEXT, provider_id TEXT,
        provider_email TEXT, avatar_url TEXT, updated_at TEXT, UNIQUE (provider, provider_id))`);
    return () => handleSocialLogin({
        provider: 'google', providerId: '123', email: 'tk12@example.test', emailVerified: true,
    });
}

test('Google: ghi liên kết hồ sơ lỗi thì thử lại được, chưa gắn nhà cung cấp', async t => {
    const { state, snapshot, accept } = fixture(t);
    const social = googleLogin(state);
    interruptMembership(state);
    const before = snapshot();
    await assert.rejects(social(), { code: 'ER_BAD_NULL_ERROR' });
    assert.deepEqual(snapshot(), before);
    assert.deepEqual(state.all('SELECT * FROM user_auth_providers'), []);

    state.before = null;
    const retry = await social();
    assert.equal(retry.treeClanId, 3);
    assert.equal(retry.user.id, 12);
    assert.deepEqual(state.all('SELECT user_id FROM user_auth_providers'), [{ user_id: 12 }]);
    const saved = snapshot();
    assert.deepEqual(saved.invitations.map(i => i.status), ['revoked', 'accepted']);
    assert.deepEqual(saved.links.filter(l => l.account_id === 12).map(l => [l.clan_id, l.person_id]), [[3, 112]]);
    assert.equal((await accept(first)).statusCode, 409);
    assert.equal((await accept(duplicate)).statusCode, 409);
    assert.deepEqual(snapshot(), saved);
});

for (const method of ['Google', 'mật khẩu']) {
    test(`${method}: bảng liên kết cũ yêu cầu person_id vẫn cho nhận khi chưa có hồ sơ`, async t => {
        const { state, accept, snapshot } = fixture(t);
        state.sqlite.exec('UPDATE accounts SET person_id = NULL WHERE id = 12');
        interruptMembership(state);
        const before = revisions();
        const result = method === 'Google' ? await googleLogin(state)() : (await accept(first)).body;
        assert.equal(result.user.id, 12);
        assert.equal(result.user.profile_completed, 0);
        assert.equal(jwt.verify(result.token, process.env.JWT_SECRET).invite_clan_id, 3);
        const saved = snapshot();
        assert.deepEqual(saved.revisions, before);
        assert.deepEqual(saved.events, []);
        assert.deepEqual(saved.links.filter(l => l.account_id === 12), []);
        assert.deepEqual(saved.invitations.map(i => i.status).sort(), ['accepted', 'revoked']);
    });
}

test('hai lời mời khác họ trước khi có hồ sơ: thử lại bước hoàn thiện sau lỗi ký phiên', async t => {
    t.mock.method(console, 'error', () => {});
    const { updateMyProfile } = require('../src/modules/me/me.controller');
    const { state, invite, accept, events, snapshot } = fixture(t);
    const other = 'f'.repeat(40);
    invite(other, 12, 7);
    state.sqlite.exec(`
        UPDATE accounts SET person_id = NULL, profile_completed = 0 WHERE id = 12;
        UPDATE invitations SET generation = CASE WHEN clan_id = 3 THEN 4 ELSE 8 END;
    `);
    // Bảng cũ chỉ lưu liên kết sau khi đã tạo người trên cây.
    interruptMembership(state);
    const before = revisions();
    for (const [token, clan, generation] of [[first, 3, 4], [other, 7, 8]]) {
        const res = await accept(token);
        assert.equal(res.statusCode, 200);
        assert.equal(res.body.next, '/complete-profile');
        const user = jwt.verify(res.body.token, process.env.JWT_SECRET);
        assert.deepEqual([user.id, user.invite_clan_id, user.invite_generation], [12, clan, generation]);
    }
    state.before = null;
    const saved = snapshot();
    assert.deepEqual(saved.invitations.map(i => i.status), ['accepted', 'revoked', 'accepted']);
    assert.deepEqual(saved.revisions, before);
    assert.deepEqual(saved.events, []);
    const people = () => state.all('SELECT clan_id, generation FROM people WHERE email = ?', 'tk12@example.test');
    // Đăng nhập lại không còn gợi ý họ và đời trên phiên nhận lời mời.
    const complete = () => call(state, updateMyProfile, 12, {
        body: { full_name: 'Mai An', gender: '2' }, events,
    });
    const sign = t.mock.method(jwt, 'sign', () => { throw new Error('fixture'); });
    const failed = await complete();
    assert.equal(sign.mock.callCount(), 1);
    sign.mock.restore();
    assert.equal(failed.statusCode, 500);
    assert.deepEqual(people(), []);
    assert.deepEqual(snapshot(), saved);

    const retry = await complete();
    assert.equal(retry.statusCode, 200);
    assert.deepEqual(people(), [{ clan_id: 7, generation: 8 }]);
    assert.deepEqual(events.map(e => [e.room, e.data.action]), [['clan_7', 'person_created']]);
    assert.equal(events[0].data.previous_revision, before[1]);
    assert.equal(events[0].data.revision, getTreeRevision(7));
    assert.equal(getTreeRevision(3), before[0]);
    const done = snapshot();
    for (const token of [first, duplicate, other]) assert.equal((await accept(token)).statusCode, 409);
    assert.deepEqual(snapshot(), done);
});

for (const existing of [true, false]) {
    test(`bảng cũ chờ person_id: hết hạn khi gắn họ phải hoàn tác ${existing ? 'mật khẩu tài khoản thiếu hồ sơ' : 'tài khoản mới'}`, async t => {
        const { state, accept, snapshot } = fixture(t);
        const deadline = new Date('2030-01-01T12:00:00').getTime();
        t.mock.timers.enable({ apis: ['Date'], now: deadline - 1000 });
        state.sqlite.prepare("UPDATE invitations SET expires_at = '2030-01-01 12:00:00' WHERE token_hash = ?")
            .run(hashInviteToken(first));
        state.sqlite.exec(existing
            ? "UPDATE accounts SET person_id = NULL, profile_completed = 1, password = 'old' WHERE id = 12"
            : 'DELETE FROM accounts WHERE id = 12');
        interruptMembership(state, () => t.mock.timers.setTime(deadline));
        const before = snapshot();
        const failed = await accept(first);
        assert.equal(failed.statusCode, 410);
        assert.equal(failed.body.token, undefined);
        assert.deepEqual(snapshot(), before);

        const retry = await accept(duplicate);
        assert.equal(retry.statusCode, 200);
        assert.equal(retry.body.next, '/complete-profile');
        const saved = snapshot();
        assert.deepEqual(saved.invitations.map(i => i.status), ['expired', 'accepted']);
        assert.equal(saved.accounts.filter(a => a.email === 'tk12@example.test').length, 1);
        assert.deepEqual(saved.revisions, before.revisions);
        assert.deepEqual(saved.events, []);
        assert.equal((await accept(first)).statusCode, 410);
        assert.equal((await accept(duplicate)).statusCode, 409);
        assert.deepEqual(snapshot(), saved);
    });
}
