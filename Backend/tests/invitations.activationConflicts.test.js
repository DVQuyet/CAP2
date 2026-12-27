const test = require('node:test');
const assert = require('node:assert/strict');
const { email, token, password, body, social, fixture, assertActivation, assertTreeActivation, snapshot, callback } = require('./helpers.invitationActivation');
const { call } = require('./helpers.sqliteDb');
const { hashInviteToken } = require('../src/modules/invitations/invitation.service');
const mail = require('../src/shared/utils/email');
const { acceptInvitation, createInvitation, verifyInvitation } = require('../src/modules/invitations/invitation.controller');
const { handleSocialLogin } = require('../src/modules/auth/socialAuth.service');

test('mời lại lỗi gửi thư: cả hai link bị thu hồi, Google và mật khẩu không mở tài khoản cũ', async t => {
    const state = fixture(t);
    const events = [];
    const before = snapshot();
    let undelivered;
    t.mock.method(console, 'error', () => {});
    t.mock.method(mail, 'isSmtpConfigured', () => true);
    t.mock.method(mail, 'sendMail', async ({ text }) => {
        undelivered = text.match(/[?&]token=([a-f0-9]+)/)?.[1];
        throw new Error('SMTP timeout');
    });
    const created = await call(state, createInvitation, 20, { body: { email }, events });
    assert.equal(created.statusCode, 502);
    assert.equal(created.body.invite_link, undefined);
    assert.ok(undelivered);
    assert.notEqual(undelivered, token);
    for (const key of [token, undelivered]) {
        const verify = await call(state, verifyInvitation, null, { query: { token: key } });
        const accept = await call(state, acceptInvitation, null, { body: { ...body, token: key }, events });
        assert.equal(verify.statusCode, 409);
        assert.equal(verify.body.message, 'Lời mời đã bị thu hồi.');
        assert.equal(verify.body.used, false);
        assert.equal(verify.body.expired, false);
        assert.equal(accept.statusCode, 409);
        assert.equal(accept.body.message, verify.body.message);
        assert.equal(accept.body.token, undefined);
    }
    const result = await social();
    assert.equal(result.accountDisabled, true);
    assert.equal(result.token, undefined);
    assert.equal(result.treeClanId, undefined);
    assert.deepEqual(state.all('SELECT status, password FROM accounts WHERE id = 12'),
        [{ status: 'rejected', password: null }]);
    assert.deepEqual(state.all('SELECT status, accepted_at FROM invitations'),
        [{ status: 'revoked', accepted_at: null }, { status: 'revoked', accepted_at: null }]);
    assert.deepEqual(state.all('SELECT * FROM user_auth_providers'), []);
    assert.deepEqual(events, []);
    assert.deepEqual(snapshot(), before);
});

test('đổi email sau kích hoạt: link đã dùng và link bị thay không tạo lại tài khoản ở email cũ', async t => {
    const { updateProfile } = require('../src/modules/member/memberProfile.controller');
    const { getAccountAccess, isTokenRevoked } = require('../src/middleware/authMiddleware');
    const jwt = require('jsonwebtoken');
    const state = fixture(t);
    t.mock.timers.enable({ apis: ['Date'], now: new Date('2030-01-01T12:00:00').getTime() });
    t.mock.method(mail, 'isSmtpConfigured', () => false);
    const before = snapshot();
    const events = [];
    const created = await call(state, createInvitation, 20, { body: { email: ' TK12@example.test ' }, events });
    assert.equal(created.statusCode, 201);
    const latest = new URL(created.body.invite_link).searchParams.get('token');
    const activated = await call(state, acceptInvitation, null, { body: { ...body, token: latest }, events });
    assert.equal(activated.statusCode, 200);
    assert.equal(activated.body.user.id, 12);
    assertTreeActivation(before, events);

    t.mock.timers.tick(2000);
    const changed = await call(state, updateProfile, 12, {
        body: { email: ' NEW@example.test ', current_password: password },
    });
    assert.equal(changed.statusCode, 200);
    const access = await getAccountAccess(12);
    assert.equal(isTokenRevoked(access, jwt.decode(activated.body.token)), true);
    assert.equal(isTokenRevoked(access, jwt.decode(changed.body.token)), false);
    assert.equal(jwt.decode(changed.body.token).email, 'new@example.test');

    const afterChange = snapshot();
    const accounts = () => state.all('SELECT id, email, status, password, password_changed_at FROM accounts ORDER BY id');
    const saved = accounts();
    for (const [key, used, message] of [
        [token, false, 'Lời mời đã bị thu hồi.'],
        [latest, true, 'Lời mời đã được sử dụng.'],
    ]) {
        const verify = await call(state, verifyInvitation, null, { query: { token: key } });
        assert.equal(verify.statusCode, 409);
        assert.equal(verify.body.used, used);
        assert.equal(verify.body.message, message);
        const retry = await call(state, acceptInvitation, null, { body: { ...body, token: key }, events });
        assert.equal(retry.statusCode, 409);
        assert.equal(retry.body.message, message);
        assert.equal(retry.body.token, undefined);
    }
    const oldEmail = await social();
    assert.equal(oldEmail.requiresRegistration, true);
    assert.equal(oldEmail.invite, null);
    assert.equal(oldEmail.token, undefined);
    assert.deepEqual(accounts(), saved);
    assert.deepEqual(state.all('SELECT id FROM accounts WHERE email = ?', email), []);
    assert.deepEqual(snapshot(), afterChange);
    assert.equal(events.length, 1);
});

for (const winner of ['Google', 'mật khẩu']) {
    test(`cùng lời mời: ${winner} hoàn tất khi lượt kia thử lại sau khóa chéo, cây chỉ đổi một lần`, async t => {
        const state = fixture(t);
        const before = snapshot();
        const events = [];
        const passwordLogin = () => call(state, acceptInvitation, null, { body, events });
        let interrupted = false;
        let accepted;
        let saved;
        // SQLite chỉ có một kết nối. Cho lượt thắng chạy sau rollback, trước BEGIN kế tiếp.
        state.before = async sql => {
            if (!interrupted && /^UPDATE invitations SET status = CASE/.test(sql)) {
                interrupted = true;
                throw Object.assign(new Error('fixture deadlock'), { code: 'ER_LOCK_DEADLOCK' });
            }
            if (interrupted && /^SET TRANSACTION/.test(sql)) {
                state.before = null;
                assert.equal(state.sqlite.isTransaction, false);
                assert.deepEqual(snapshot(), before);
                assert.deepEqual(state.all('SELECT status FROM invitations'), [{ status: 'pending' }]);
                if (winner === 'Google') await callback(t, events);
                else accepted = await passwordLogin();
                saved = snapshot();
            }
        };
        if (winner === 'Google') {
            const refused = await passwordLogin();
            assert.equal(refused.statusCode, 409);
            assert.equal(refused.body.token, undefined);
        } else {
            await callback(t, events);
            assert.equal(accepted.statusCode, 200);
        }
        assert.deepEqual(snapshot(), saved);
        assert.deepEqual(state.all('SELECT user_id FROM user_auth_providers'), [{ user_id: 12 }]);
        assert.equal((await passwordLogin()).statusCode, 409);
        assertActivation(state, before, events);
    });
}

// Cả hai lượt có thể chưa thấy liên kết khi lượt đầu chưa commit.
// SQLite chỉ có một kết nối: ẩn kết quả tra nhà cung cấp đầu tiên của lượt chờ.
async function delayProviderRead(t) {
    const db = require('../src/config/db');
    const connection = await db.getConnection();
    const query = connection.query;
    let delayed = false;
    connection.query = async (sql, params) => {
        if (!delayed && /FROM user_auth_providers uap/.test(sql)) {
            delayed = true;
            return [[]];
        }
        return query(sql, params);
    };
    t.mock.method(db, 'getConnection', async () => connection, { times: 1 });
    return () => assert.ok(delayed);
}

for (const changedEmail of [false, true]) {
    test(`hai callback Google cùng mã nhà cung cấp (đổi email: ${changedEmail}) chỉ gắn và thu hồi mật khẩu một lần`, async t => {
        const state = fixture(t);
        const before = snapshot();
        const events = [];
        await callback(t, events);
        if (changedEmail) {
            state.sqlite.exec("UPDATE accounts SET status = 'pending' WHERE id = 13");
            state.insert('invitations', {
                email: 'tk13@example.test', token_hash: hashInviteToken('b'.repeat(40)), clan_id: 3,
                status: 'pending', expires_at: '2099-01-01 00:00:00',
            });
        }
        const saved = () => ({
            accounts: state.all('SELECT * FROM accounts ORDER BY id'),
            links: state.all('SELECT user_id FROM user_auth_providers'),
            notices: state.all('SELECT receiver_account_id FROM notifications'),
            invitations: state.all('SELECT * FROM invitations ORDER BY id'),
            revisions: snapshot(),
        });
        const activated = saved();
        assert.deepEqual(activated.notices, [{ receiver_account_id: 12 }]);
        const checkRead = await delayProviderRead(t);
        const retry = await handleSocialLogin({
            provider: 'google', providerId: '123', email: changedEmail ? 'tk13@example.test' : email, emailVerified: true,
        });
        checkRead();
        assert.equal(retry.user.id, 12);
        assert.equal(retry.passwordVoided, undefined);
        assert.equal(retry.treeClanId, undefined);
        assert.deepEqual(saved(), activated);
        assert.equal((await call(state, acceptInvitation, null, { body, events })).statusCode, 409);
        assert.deepEqual(saved(), activated);
        assert.deepEqual(events.map(e => [e.room, e.data.previous_revision, e.data.revision]),
            [['clan_3', before[3], activated.revisions[3]]]);
    });
}

test('liên kết Google vừa được ghi ở tài khoản khác trước INSERT: hoàn tác kích hoạt rồi đọc lại', async t => {
    const state = fixture(t);
    const db = require('../src/config/db');
    const connection = await db.getConnection();
    const query = connection.query;
    // Lượt khác đã ghi nhưng hai lần tra trước INSERT chưa thấy. Giữ bản ghi qua rollback của lượt thua.
    state.insert('user_auth_providers', { provider: 'google', provider_id: '123', user_id: 13 });
    const before = snapshot();
    const account = () => state.all('SELECT * FROM accounts WHERE id = 12');
    const pending = account();
    let inserted = false;
    connection.query = async (sql, params) => {
        if (/FROM user_auth_providers uap/.test(sql)) return [[]];
        if (/INSERT INTO user_auth_providers/.test(sql)) inserted = true;
        try {
            return await query(sql, params);
        } catch (error) {
            if (!/UNIQUE constraint failed: user_auth_providers/.test(error.message)) throw error;
            throw Object.assign(error, { code: 'ER_DUP_ENTRY' });
        }
    };
    t.mock.method(db, 'getConnection', async () => connection, { times: 1 });
    const result = await social();
    assert.ok(inserted);
    assert.equal(result.user.id, 13);
    assert.equal(result.treeClanId, undefined);
    assert.equal(result.passwordVoided, undefined);
    assert.deepEqual(state.all('SELECT user_id FROM user_auth_providers'), [{ user_id: 13 }]);
    assert.deepEqual(state.all('SELECT status, accepted_at FROM invitations'), [{ status: 'pending', accepted_at: null }]);
    assert.deepEqual(state.all('SELECT receiver_account_id FROM notifications'), []);
    assert.deepEqual(account(), pending);
    assert.deepEqual(snapshot(), before);

    const events = [];
    assert.equal((await call(state, acceptInvitation, null, { body, events })).statusCode, 200);
    assert.equal((await social()).user.id, 13);
    assertActivation(state, before, events);
});

test('trùng khóa nhưng liên kết không còn: không tự gắn theo email lần nữa sau khi hoàn tác', async t => {
    const state = fixture(t);
    const before = snapshot();
    const account = () => state.all('SELECT * FROM accounts WHERE id = 12');
    const saved = account();
    let attempts = 0;
    state.before = sql => {
        if (/^INSERT INTO user_auth_providers/.test(sql)) {
            attempts++;
            throw Object.assign(new Error('fixture duplicate'), { code: 'ER_DUP_ENTRY' });
        }
    };
    await assert.rejects(social(), /Không tìm thấy liên kết OAuth/);
    assert.equal(attempts, 1);
    assert.equal(state.sqlite.isTransaction, false);
    assert.deepEqual(account(), saved);
    assert.deepEqual(state.all('SELECT status, accepted_at FROM invitations'), [{ status: 'pending', accepted_at: null }]);
    assert.deepEqual(state.all('SELECT user_id FROM user_auth_providers'), []);
    assert.deepEqual(state.all('SELECT receiver_account_id FROM notifications'), []);
    assert.deepEqual(snapshot(), before);
    state.before = null;
    const events = [];
    await callback(t, events);
    assertActivation(state, before, events);
});

test('Google chưa gắn: email trùng sau chuẩn hóa không tự chọn tài khoản để kích hoạt', async t => {
    const state = fixture(t);
    const before = snapshot();
    const events = [];
    const duplicate = () => state.insert('accounts', { id: 90, email: ' TK12@example.test', status: 'active' });
    duplicate();
    const accounts = () => state.all('SELECT * FROM accounts WHERE id IN (12, 90) ORDER BY id');
    const saved = accounts();
    const conflict = await social();
    assert.equal(conflict.code, 'AMBIGUOUS_ACCOUNT_EMAIL');
    assert.equal(conflict.accountDisabled, true);
    assert.equal(conflict.token, undefined);
    assert.equal(conflict.treeClanId, undefined);
    assert.deepEqual(await social(), conflict);
    const unverified = await handleSocialLogin({ provider: 'google', providerId: '123', email, emailVerified: false });
    assert.equal(unverified.code, 'SOCIAL_EMAIL_UNVERIFIED');
    assert.deepEqual(accounts(), saved);
    assert.deepEqual(state.all('SELECT * FROM user_auth_providers'), []);
    assert.deepEqual(state.all('SELECT status FROM invitations'), [{ status: 'pending' }]);
    assert.deepEqual(snapshot(), before);

    state.sqlite.exec('DELETE FROM accounts WHERE id = 90');
    await callback(t, events);
    duplicate();
    const checkRead = await delayProviderRead(t);
    const linked = await social();
    checkRead();
    assert.equal(linked.user.id, 12);
    assert.equal(linked.passwordVoided, undefined);
    assert.equal(linked.treeClanId, undefined);
    assertActivation(state, before, events);
});

for (const mode of ['Google', 'mật khẩu']) {
    test(`${mode}: tài khoản cùng email vừa xuất hiện khi chờ khóa họ không kích hoạt nhầm hồ sơ cũ`, async t => {
        const state = fixture(t);
        state.sqlite.exec("UPDATE accounts SET email = ' TK12@example.test ' WHERE id = 12");
        const before = snapshot();
        const events = [];
        const db = require('../src/config/db');
        const connection = await db.getConnection();
        const query = connection.query;
        state.insert('accounts', { id: 90, email, status: 'active' });
        const accounts = () => state.all('SELECT * FROM accounts WHERE id IN (12, 90) ORDER BY id');
        const saved = accounts();
        state.sqlite.exec('DELETE FROM account_clans WHERE account_id = 12');
        // Mô phỏng READ COMMITTED. Hàng 90 đã lưu ngoài giao dịch nhưng chưa thấy trước khi chờ khóa họ.
        let waited = false;
        connection.query = async (sql, params) => {
            if (/FROM clans WHERE id =/.test(sql)) waited = true;
            const result = await query(sql, params);
            if (!waited && /FROM accounts WHERE LOWER\(TRIM\(email\)\)/.test(sql)) {
                return [result[0].filter(row => row.id !== 90)];
            }
            return result;
        };
        t.mock.method(db, 'getConnection', async () => connection, { times: 1 });
        const run = async () => mode === 'Google' ? social() : (await call(state, acceptInvitation, null, { body, events })).body;
        const conflict = await run();
        assert.equal(waited, true);
        assert.equal(conflict.code, 'AMBIGUOUS_ACCOUNT_EMAIL');
        assert.equal(conflict.token, undefined);
        assert.equal(state.sqlite.isTransaction, false);
        assert.deepEqual(state.all('SELECT * FROM account_clans WHERE account_id = 12'), []);
        assert.deepEqual(state.all('SELECT * FROM notifications WHERE receiver_account_id = 12'), []);
        assert.deepEqual(await run(), conflict);
        assert.deepEqual(accounts(), saved);
        assert.deepEqual(state.all('SELECT * FROM user_auth_providers'), []);
        assert.deepEqual(state.all('SELECT status FROM invitations'), [{ status: 'pending' }]);
        assert.deepEqual(snapshot(), before);
        assert.deepEqual(events, []);
    });
}

test('Google: lỗi khóa ngoại hoãn đến COMMIT không để lại liên kết, thông báo hay phiên bản cây', async t => {
    const state = fixture(t);
    const events = [];
    const before = snapshot();
    // Lệnh INSERT nhà cung cấp vẫn thành công. SQLite chỉ kiểm tra khóa ngoại khi COMMIT.
    state.sqlite.exec(`
        PRAGMA foreign_keys = ON;
        UPDATE accounts SET password = 'old-hash' WHERE id = 12;
        CREATE TABLE allowed_provider (id INTEGER PRIMARY KEY);
        CREATE TABLE provider_check (
            id INTEGER REFERENCES allowed_provider(id) DEFERRABLE INITIALLY DEFERRED
        );
        CREATE TRIGGER check_provider AFTER INSERT ON user_auth_providers
        BEGIN INSERT INTO provider_check VALUES (NEW.user_id); END;
    `);
    const account = () => state.all('SELECT * FROM accounts WHERE id = 12');
    const notices = () => state.all('SELECT type FROM notifications WHERE receiver_account_id = 12');
    const previous = account();
    await assert.rejects(social(), /FOREIGN KEY constraint failed/);
    assert.equal(state.sqlite.isTransaction, false);
    assert.deepEqual(account(), previous);
    assert.deepEqual(state.all('SELECT status, accepted_at FROM invitations'), [{ status: 'pending', accepted_at: null }]);
    assert.deepEqual(state.all('SELECT * FROM provider_check'), []);
    assert.deepEqual(state.all('SELECT * FROM user_auth_providers'), []);
    assert.deepEqual(notices(), []);
    assert.deepEqual(snapshot(), before);

    state.insert('allowed_provider', { id: 12 });
    await callback(t, events);
    await callback(t, events);
    assert.equal((await call(state, acceptInvitation, null, { body, events })).statusCode, 409);
    assert.deepEqual(state.all('SELECT user_id FROM user_auth_providers'), [{ user_id: 12 }]);
    assert.deepEqual(notices(), [{ type: 'security' }]);
    assertActivation(state, before, events);
});
