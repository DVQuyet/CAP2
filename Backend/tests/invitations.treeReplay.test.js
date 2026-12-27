process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const { hashInviteToken } = require('../src/modules/invitations/invitation.service');
const { acceptInvitation, verifyInvitation } = require('../src/modules/invitations/invitation.controller');
const { updateTreePerson } = require('../src/modules/genealogy/tree.controller');
const { getTreeRevision } = require('../src/modules/genealogy/treeRevision');
const { handleSocialLogin } = require('../src/modules/auth/socialAuth.service');

const email = 'tk12@example.test';
const password = 'Matkhau4789!';
const first = 'a'.repeat(40);
const other = 'b'.repeat(40);
const revisions = () => [getTreeRevision(3), getTreeRevision(7)];
const accept = (state, token, events) => call(state, acceptInvitation, null, {
    body: { token, password, confirm_password: password }, events,
});

const social = () => handleSocialLogin({ provider: 'google', providerId: '123', email, emailVerified: true });

function fixture(t) {
    const state = seedTwoClans(createSqliteDb());
    t.after(() => state.sqlite.close());
    state.insert('accounts', { id: 1, email: 'admin@example.test', role_id: 1 });
    state.sqlite.exec(`
        UPDATE accounts SET status = 'pending' WHERE id = 12;
        CREATE TABLE user_auth_providers (user_id INT, provider TEXT, provider_id TEXT, provider_email TEXT,
            avatar_url TEXT, updated_at TEXT, UNIQUE (provider, provider_id));
    `);
    for (const clan_id of [3, 7]) state.insert('subscriptions', { clan_id, plan_id: 1, status: 'active' });
    for (const token of [first, other]) {
        state.insert('invitations', {
            email, token_hash: hashInviteToken(token), clan_id: 3, status: 'pending', expires_at: '2099-01-01 00:00:00',
        });
    }
    return state;
}

async function move(state, clan_id) {
    const before = revisions();
    const res = await call(state, updateTreePerson, 1, { params: { id: '112' }, body: { clan_id } });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    const after = revisions();
    for (const i of [0, 1]) assert.notEqual(after[i], before[i]);
    assert.deepEqual(state.all('SELECT clan_id FROM account_clans WHERE account_id = 12'), [{ clan_id }]);
}

function snapshot(state) {
    return {
        revisions: revisions(),
        account: state.all('SELECT * FROM accounts WHERE id = 12'),
        links: state.all('SELECT * FROM account_clans WHERE account_id = 12'),
        person: state.all('SELECT * FROM people WHERE id = 112'),
        invitations: state.all('SELECT * FROM invitations ORDER BY id'),
        providers: state.all('SELECT * FROM user_auth_providers'),
    };
}

test('xác nhận COMMIT về chậm: chuyển họ và mở lại hai link trước phản hồi không mất phiên bản cây', async t => {
    const db = require('../src/config/db');
    const state = fixture(t);
    const events = [];
    const connection = await db.getConnection();
    const commit = connection.commit;
    let moved, replays;
    t.mock.method(db, 'getConnection', async () => connection, { times: 1 });
    connection.commit = async () => {
        await commit();
        // Đã nhả khóa trong DB, controller của lượt thắng chưa phát sự kiện.
        await move(state, 7);
        moved = snapshot(state);
        replays = [await accept(state, first, events), await accept(state, other, events)];
    };
    const winner = await accept(state, first, events);
    assert.equal(winner.statusCode, 200);
    assert.equal(winner.body.user.id, 12);
    assert.deepEqual(replays.map(res => res.statusCode), [409, 409]);
    assert.ok(replays.every(res => !res.body.token));
    const saved = snapshot(state);
    assert.deepEqual(saved.invitations.map(i => i.status), ['accepted', 'revoked']);
    assert.deepEqual(saved.links.map(link => link.clan_id), [7]);
    assert.notEqual(saved.revisions[0], moved.revisions[0]);
    assert.equal(saved.revisions[1], moved.revisions[1]);
    assert.deepEqual(saved, { ...moved, revisions: saved.revisions });
    assert.deepEqual(events.map(e => [e.room, e.data.previous_revision, e.data.revision]),
        [['clan_3', moved.revisions[0], saved.revisions[0]]]);
});

test('đã kích hoạt rồi chuyển họ: mở link đã dùng và link trùng không phục hồi họ cũ', async t => {
    const state = fixture(t);
    const events = [];
    const accepted = await accept(state, first, events);
    assert.equal(accepted.statusCode, 200);
    assert.deepEqual(events.map(e => e.room), ['clan_3']);
    await move(state, 7);
    const saved = snapshot(state);
    assert.deepEqual(saved.invitations.map(i => i.status), ['accepted', 'revoked']);
    for (const token of [first, other]) {
        const checked = await call(state, verifyInvitation, null, { query: { token } });
        assert.equal(checked.statusCode, 409);
        assert.equal(checked.body.used, token === first);
        const retry = await accept(state, token, events);
        assert.equal(retry.statusCode, 409);
        assert.equal(retry.body.message, checked.body.message);
        assert.equal(retry.body.token, undefined);
        assert.deepEqual(snapshot(state), saved);
        assert.equal(events.length, 1);
    }
});

test('chuyển họ khi đang chờ: link chỉ kích hoạt một lần khi hồ sơ quay về đúng họ', async t => {
    const state = fixture(t);
    const events = [];
    await move(state, 7);
    const saved = snapshot(state);
    const refused = await accept(state, first, events);
    assert.equal(refused.statusCode, 409);
    assert.equal(refused.body.code, 'ACCOUNT_IN_OTHER_CLAN');
    const google = await social();
    assert.equal(google.accountPending, true);
    assert.equal(google.token, undefined);
    assert.equal(google.treeClanId, undefined);
    assert.deepEqual(snapshot(state), saved);
    assert.deepEqual(events, []);

    await move(state, 3);
    const before = revisions();
    const retry = await accept(state, first, events);
    assert.equal(retry.statusCode, 200);
    assert.equal(retry.body.user.id, 12);
    assert.equal(retry.body.user.status, 'active');
    assert.equal((await accept(state, first, events)).statusCode, 409);
    assert.deepEqual(events.map(e => e.room), ['clan_3']);
    assert.equal(events[0].data.previous_revision, before[0]);
    assert.equal(events[0].data.revision, getTreeRevision(3));
    assert.equal(getTreeRevision(7), before[1]);
    assert.deepEqual(snapshot(state).invitations.map(i => i.status), ['accepted', 'revoked']);
});

function expireLatestWhileWaiting(t, state, waitFor = /^SELECT clan_id FROM people/) {
    const deadline = new Date('2030-01-01T12:00:00').getTime();
    t.mock.timers.enable({ apis: ['Date'], now: deadline - 1000 });
    state.sqlite.prepare("UPDATE invitations SET role = 'manager', generation = 8, expires_at = '2030-01-01 12:00:00' WHERE token_hash = ?")
        .run(hashInviteToken(other));
    state.before = sql => {
        if (waitFor.test(sql)) t.mock.timers.setTime(deadline);
    };
}

test('Google: link mới hết hạn lúc chờ hồ sơ, nhận đúng vai trò từ link còn hạn', async t => {
    const state = fixture(t);
    state.sqlite.prepare('UPDATE invitations SET generation = 4 WHERE token_hash = ?').run(hashInviteToken(first));
    expireLatestWhileWaiting(t, state);
    const google = await social();
    assert.equal(google.treeClanId, 3);
    assert.equal(google.user.id, 12);
    assert.equal(google.user.role_id, 3);
    assert.equal(google.user.invite_generation, 4);
    assert.deepEqual(snapshot(state).invitations.map(i => i.status), ['accepted', 'expired']);
    assert.equal((await social()).treeClanId, undefined);
    assert.equal((await accept(state, other, [])).statusCode, 410);
    assert.equal((await accept(state, first, [])).statusCode, 409);
});

test('Google: vẫn kiểm tra dòng họ của link còn hạn sau khi chờ hồ sơ', async t => {
    const state = fixture(t);
    state.sqlite.prepare('UPDATE invitations SET clan_id = 7 WHERE token_hash = ?').run(hashInviteToken(first));
    expireLatestWhileWaiting(t, state);
    const before = snapshot(state);
    const google = await social();
    assert.equal(google.accountPending, true);
    assert.equal(google.token, undefined);
    assert.equal(google.treeClanId, undefined);
    assert.deepEqual(snapshot(state), before);
    assert.equal((await accept(state, other, [])).statusCode, 410);
});

test('Google: không bỏ qua link mới còn hạn của họ khác để kích hoạt bằng link cũ', async t => {
    const state = fixture(t);
    state.sqlite.prepare('UPDATE invitations SET clan_id = 7 WHERE token_hash = ?').run(hashInviteToken(other));
    const before = snapshot(state);
    assert.equal((await social()).accountPending, true);
    assert.deepEqual(snapshot(state), before);
});

test('Google: link còn hạn đúng họ vẫn phải chờ gói có chỗ sau khi link họ khác hết hạn', async t => {
    const state = fixture(t);
    state.sqlite.prepare('UPDATE invitations SET clan_id = 7 WHERE token_hash = ?').run(hashInviteToken(other));
    state.sqlite.exec('UPDATE plans SET account_limit = 1');
    expireLatestWhileWaiting(t, state);
    const before = snapshot(state);
    const denied = await social();
    assert.equal(denied.accountPending, true);
    assert.equal(denied.token, undefined);
    assert.deepEqual(snapshot(state), before);

    state.sqlite.exec('UPDATE plans SET account_limit = 10');
    const retry = await social();
    assert.equal(retry.treeClanId, 3);
    assert.equal(retry.user.role_id, 3);
    assert.deepEqual(snapshot(state).invitations.map(i => i.status), ['accepted', 'expired']);
});

test('mật khẩu: hết hạn lúc chờ hồ sơ không tự chuyển sang link khác cùng email', async t => {
    const state = fixture(t);
    expireLatestWhileWaiting(t, state);
    const before = snapshot(state);
    const events = [];
    const refused = await accept(state, other, events);
    assert.equal(refused.statusCode, 410);
    assert.equal(refused.body.token, undefined);
    assert.deepEqual(snapshot(state), before);
    assert.deepEqual(events, []);

    assert.equal((await accept(state, first, events)).statusCode, 200);
    assert.deepEqual(events.map(e => e.room), ['clan_3']);
    assert.deepEqual(snapshot(state).invitations.map(i => i.status), ['accepted', 'expired']);
});

test('Google: hết hạn khi ghi liên kết thì hoàn tác trước khi kiểm tra link còn lại của họ khác', async t => {
    const state = fixture(t);
    state.sqlite.prepare('UPDATE invitations SET clan_id = 7 WHERE token_hash = ?').run(hashInviteToken(first));
    state.sqlite.exec('DELETE FROM account_clans WHERE account_id = 12');
    expireLatestWhileWaiting(t, state, /^INSERT INTO account_clans/);
    const before = snapshot(state);
    const result = await social();
    assert.equal(result.accountPending, true);
    assert.equal(result.token, undefined);
    assert.equal(result.treeClanId, undefined);
    assert.deepEqual(snapshot(state), before);
    assert.equal(state.sqlite.isTransaction, false);
    assert.equal((await accept(state, other, [])).statusCode, 410);
});

test('Google: hết hạn khi ghi liên kết, chỉ dùng vai trò và đời của link còn hạn sau khi hoàn tác', async t => {
    const state = fixture(t);
    state.sqlite.prepare('UPDATE invitations SET generation = 4 WHERE token_hash = ?').run(hashInviteToken(first));
    expireLatestWhileWaiting(t, state, /^INSERT INTO account_clans/);
    const result = await social();
    assert.equal(result.user.role_id, 3);
    assert.equal(result.user.invite_generation, 4);
    assert.equal(result.treeClanId, 3);
    const saved = snapshot(state);
    assert.deepEqual(saved.invitations.map(i => i.status), ['accepted', 'expired']);
    assert.equal(saved.providers.length, 1);
    assert.equal((await accept(state, other, [])).statusCode, 410);
    assert.deepEqual(snapshot(state), saved);
    assert.equal((await social()).treeClanId, undefined);
    assert.deepEqual(snapshot(state).account, saved.account);
});

test('Google: hai link lần lượt quá hạn khi ghi liên kết, dừng ở trạng thái chờ của tài khoản cũ', async t => {
    const state = fixture(t);
    const deadline = new Date('2030-01-01T12:00:00').getTime();
    t.mock.timers.enable({ apis: ['Date'], now: deadline - 1000 });
    state.sqlite.prepare("UPDATE invitations SET expires_at = '2030-01-01 12:00:01' WHERE token_hash = ?")
        .run(hashInviteToken(first));
    state.sqlite.prepare("UPDATE invitations SET expires_at = '2030-01-01 12:00:00' WHERE token_hash = ?")
        .run(hashInviteToken(other));
    // Lời mời thứ ba vẫn còn hạn, nhưng không tiếp tục thử vô hạn trong cùng lượt đăng nhập.
    state.sqlite.exec('UPDATE invitations SET id = id + 10');
    state.insert('invitations', {
        id: 1, email, token_hash: hashInviteToken('c'.repeat(40)), clan_id: 3,
        status: 'pending', expires_at: '2099-01-01 00:00:00',
    });
    let writes = 0;
    state.before = sql => {
        if (/^INSERT INTO account_clans/.test(sql)) t.mock.timers.setTime(deadline + 1000 * writes++);
    };
    const before = snapshot(state);
    assert.deepEqual(await social(), { accountPending: true });
    assert.equal(writes, 2);
    assert.deepEqual(snapshot(state), before);
    assert.equal(state.sqlite.isTransaction, false);
});

for (const method of ['Mật khẩu', 'Google']) {
    test(`${method}: SQLite lỗi khi thu hồi mã trùng sau kích hoạt, nhận lại đúng mã chỉ đổi cây một lần`, async t => {
        const state = fixture(t);
        const events = [];
        // FAIL giữ các thay đổi trước lỗi, nên chính giao dịch phải hoàn tác cả hai mã và tài khoản.
        state.sqlite.exec(`
            UPDATE accounts SET password = 'old-hash' WHERE id = 12;
            DELETE FROM account_clans WHERE account_id = 12;
            CREATE TRIGGER fail_revoke AFTER UPDATE OF status ON invitations
            WHEN NEW.status = 'revoked'
              AND EXISTS (SELECT 1 FROM invitations WHERE status = 'accepted' AND accepted_at IS NOT NULL)
              AND EXISTS (SELECT 1 FROM accounts WHERE id = 12 AND status = 'active')
            BEGIN SELECT RAISE(FAIL, 'fixture revoke failed'); END;
        `);
        const before = snapshot(state);
        if (method === 'Google') {
            await assert.rejects(social(), /fixture revoke failed/);
        } else {
            const log = t.mock.method(console, 'error', () => {});
            const failed = await accept(state, other, events);
            assert.equal(failed.statusCode, 500);
            assert.equal(failed.body.token, undefined);
            assert.match(log.mock.calls[0].arguments[1].message, /fixture revoke failed/);
        }
        assert.equal(state.sqlite.isTransaction, false);
        assert.deepEqual(snapshot(state), before);
        assert.deepEqual(events, []);

        state.sqlite.exec('DROP TRIGGER fail_revoke');
        const retry = await accept(state, other, events);
        assert.equal(retry.statusCode, 200);
        assert.equal(retry.body.user.id, 12);
        assert.ok(retry.body.token);
        const saved = snapshot(state);
        assert.deepEqual(saved.invitations.map(i => i.status), ['revoked', 'accepted']);
        assert.deepEqual(saved.links.map(link => link.clan_id), [3]);
        assert.deepEqual(events.map(e => e.room), ['clan_3']);
        assert.equal(events[0].data.previous_revision, before.revisions[0]);
        assert.equal(events[0].data.revision, saved.revisions[0]);
        assert.notEqual(saved.revisions[0], before.revisions[0]);
        assert.equal(saved.revisions[1], before.revisions[1]);
        for (const token of [first, other]) {
            assert.equal((await accept(state, token, events)).statusCode, 409);
        }
        assert.deepEqual(snapshot(state), saved);
        assert.equal(events.length, 1);
    });
}

function testSkippedWrite(method, step, trigger, code, setupSql = '', column = 'status') {
    test(`${method}: không cấp phiên nếu SQLite bỏ qua lệnh ${step}`, async t => {
        const state = fixture(t);
        if (setupSql) state.sqlite.exec(setupSql);
        const before = snapshot(state);
        const events = [];
        state.sqlite.exec(`
            CREATE TRIGGER skip_accept BEFORE UPDATE OF ${column} ON ${trigger}
            BEGIN SELECT RAISE(IGNORE); END;
        `);
        if (method === 'Google') {
            await assert.rejects(social(), { code });
        } else {
            t.mock.method(console, 'error', () => {});
            const failed = await accept(state, other, events);
            assert.equal(failed.statusCode, 500);
            assert.equal(failed.body.token, undefined);
        }
        assert.equal(state.sqlite.isTransaction, false);
        assert.deepEqual(snapshot(state), before);
        assert.deepEqual(events, []);

        state.sqlite.exec('DROP TRIGGER skip_accept');
        if (method === 'Google') {
            const retry = await social();
            assert.ok(retry.token);
            assert.equal(retry.treeClanId, before.account[0].person_id ? 3 : null);
            assert.equal((await social()).treeClanId, undefined);
        } else {
            assert.equal((await accept(state, other, events)).statusCode, 200);
            assert.equal(events.length, before.account[0].person_id ? 1 : 0);
        }
        const saved = snapshot(state);
        assert.equal(saved.account[0].role_id, 3);
        assert.equal(saved.account[0].profile_completed, saved.account[0].person_id ? 1 : 0);
        assert.deepEqual(saved.invitations.map(i => i.status), ['revoked', 'accepted']);
        for (const token of [other, first, other]) {
            assert.equal((await accept(state, token, events)).statusCode, 409);
        }
        assert.deepEqual(snapshot(state), saved);
    });
}

for (const method of ['Mật khẩu', 'Google']) {
    testSkippedWrite(method, 'đổi mật khẩu cũ',
        'accounts', 'PASSWORD_WRITE_FAILED', "UPDATE accounts SET password = 'old-hash' WHERE id = 12", 'password');
    testSkippedWrite(method, 'thu hồi mã trùng',
        "invitations WHEN NEW.status = 'revoked'", 'INVITATION_REVOKE_WRITE_FAILED');
    testSkippedWrite(method, 'ghi nhận lời mời',
        "invitations WHEN NEW.status = 'accepted'", 'INVITATION_ACCEPT_WRITE_FAILED');
    testSkippedWrite(method, 'kích hoạt tài khoản cũ',
        "accounts WHEN NEW.status = 'active'", 'INVITATION_ACTIVATION_FAILED');
    testSkippedWrite(method, 'hoàn thiện hồ sơ đã có người liên kết',
        "accounts WHEN NEW.status = 'active'", 'INVITATION_ACTIVATION_FAILED',
        "UPDATE accounts SET status = 'active', profile_completed = 0 WHERE id = 12");
    testSkippedWrite(method, 'ghi vai trò của lời mời cho tài khoản chưa có hồ sơ',
        "accounts WHEN NEW.status = 'active'", 'INVITATION_ACTIVATION_FAILED',
        `UPDATE accounts SET status = 'active', person_id = NULL, profile_completed = 0, role_id = 2 WHERE id = 12;
         DELETE FROM account_clans WHERE account_id = 12;
         UPDATE invitations SET clan_id = NULL;`);
}
