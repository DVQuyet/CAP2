process.env.JWT_SECRET ||= 'test-secret';
process.env.GOOGLE_CLIENT_ID = 'test';
process.env.GOOGLE_CLIENT_SECRET = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const passport = require('passport');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const { hashInviteToken } = require('../src/modules/invitations/invitation.service');
const mail = require('../src/shared/utils/email');
const { acceptInvitation, createInvitation, verifyInvitation } = require('../src/modules/invitations/invitation.controller');
const { handleSocialLogin } = require('../src/modules/auth/socialAuth.service');
const { getTreeRevision } = require('../src/modules/genealogy/treeRevision');
const { mockRes } = require('./helpers.mockDb');
const routes = require('../src/modules/auth/auth.routes');

const email = 'tk12@example.test';
const token = 'a'.repeat(40);
const password = 'Matkhau4789!';
const body = { token, password, confirm_password: password };
const social = () => handleSocialLogin({ provider: 'google', providerId: '123', email, emailVerified: true });

function fixture(t) {
    const state = seedTwoClans(createSqliteDb());
    t.after(() => state.sqlite.close());
    state.sqlite.exec(`
        UPDATE accounts SET status = 'rejected' WHERE id = 12;
        CREATE TABLE user_auth_providers (user_id INT, provider TEXT, provider_id TEXT, provider_email TEXT,
            avatar_url TEXT, updated_at TEXT, UNIQUE (provider, provider_id));
    `);
    state.insert('subscriptions', { clan_id: 3, plan_id: 1, status: 'active' });
    state.insert('invitations', {
        email, token_hash: hashInviteToken(token), clan_id: 3, status: 'pending', expires_at: '2099-01-01 00:00:00',
    });
    return state;
}

function assertActivation(state, before, events) {
    assert.deepEqual(state.all('SELECT status FROM accounts WHERE id = 12'), [{ status: 'active' }]);
    assert.deepEqual(state.all('SELECT status FROM invitations'), [{ status: 'accepted' }]);
    assertTreeActivation(before, events);
}

function assertTreeActivation(before, events) {
    assert.notEqual(getTreeRevision(3), before[3]);
    assert.equal(getTreeRevision(7), before[7]);
    assert.equal(events.length, 1);
    const [{ room, event, data }] = events;
    assert.equal(room, 'clan_3');
    assert.equal(event, 'tree_updated');
    assert.equal(data.action, 'person_updated');
    assert.equal(data.previous_revision, before[3]);
    assert.equal(data.revision, getTreeRevision(3));
}

const snapshot = () => ({ 3: getTreeRevision(3), 7: getTreeRevision(7) });

test('kích hoạt hồ sơ cũ rồi nhận lại lời mời chỉ đổi phiên bản cây một lần', async t => {
    const state = fixture(t);
    const before = snapshot();
    const events = [];
    const res = await call(state, acceptInvitation, null, { body, events });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.treeClanId, undefined);
    assert.equal((await call(state, acceptInvitation, null, { body, events })).statusCode, 409);
    assertActivation(state, before, events);
});

test('quay lui khi ghi lời mời lỗi không đổi phiên bản cây', async t => {
    t.mock.method(console, 'error', () => {});
    const state = fixture(t);
    const before = snapshot();
    state.fail = /^UPDATE invitations SET status = 'accepted'/;
    assert.equal((await call(state, acceptInvitation, null, { body })).statusCode, 500);
    assert.deepEqual(state.all('SELECT status FROM accounts WHERE id = 12'), [{ status: 'rejected' }]);
    assert.deepEqual(snapshot(), before);
});

test('socket lỗi sau commit vẫn cấp phiên, số mới vẫn đọc được qua HTTP', async t => {
    const state = fixture(t);
    const before = snapshot();
    t.mock.method(console, 'error', () => {});
    let duringTransaction;
    const io = {
        to() {
            duringTransaction = state.sqlite.isTransaction;
            throw new Error('socket offline');
        },
    };
    const res = mockRes();
    await acceptInvitation({ app: { locals: { io } }, body }, res);
    assert.equal(res.statusCode, 200);
    assert.ok(res.body.token);
    assert.equal(duringTransaction, false);
    assert.notEqual(getTreeRevision(3), before[3]);
});

test('chưa có hồ sơ thì chờ hoàn thiện hồ sơ mới báo cây', async t => {
    const state = fixture(t);
    state.sqlite.exec(`
        UPDATE accounts SET person_id = NULL, profile_completed = 0 WHERE id = 12;
        DROP TABLE account_clans;
        CREATE TABLE account_clans (account_id INT, clan_id INT, person_id INT, status TEXT, created_at TEXT);
    `);
    const before = snapshot();
    const events = [];
    const res = await call(state, acceptInvitation, null, { body, events });
    assert.equal(res.body.next, '/complete-profile');
    assert.deepEqual(snapshot(), before);
    assert.deepEqual(events, []);
});

// Chỉ giả bước Passport gọi nhà cung cấp. Chạy callback thật sau khi dịch vụ đã commit.
async function callback(t, events) {
    const result = await social();
    assert.ok(result.token);
    const route = routes.stack.find(layer => layer.route?.path === '/google/callback').route;
    const io = { to: room => ({ emit: (event, data) => events.push({ room, event, data }) }) };
    const auth = t.mock.method(passport, 'authenticate', (_provider, _opts, done) => () => done(null, result));
    try {
        const redirect = await route.stack[0].handle({ app: { locals: { io } } }, { redirect: url => url });
        assert.ok(new URL(redirect).searchParams.has('code'));
    } finally {
        auth.mock.restore();
    }
}

test('Google kích hoạt hồ sơ cũ báo đúng họ, lần đăng nhập sau không báo lại', async t => {
    const state = fixture(t);
    const before = snapshot();
    const events = [];
    await callback(t, events);
    await callback(t, events);
    assertActivation(state, before, events);
});

test('Google quay lui khi gắn nhà cung cấp lỗi, thử lại thành công rồi mở link cũ chỉ báo cây một lần', async t => {
    const state = fixture(t);
    const before = snapshot();
    const events = [];
    state.fail = /^INSERT INTO user_auth_providers/;
    await assert.rejects(social(), { code: 'ER_TEST' });
    assert.deepEqual(state.all('SELECT status, password FROM accounts WHERE id = 12'),
        [{ status: 'rejected', password: null }]);
    assert.deepEqual(state.all('SELECT status, accepted_at FROM invitations'),
        [{ status: 'pending', accepted_at: null }]);
    assert.deepEqual(snapshot(), before);

    state.fail = null;
    await callback(t, events);
    const [account] = state.all('SELECT password, password_changed_at FROM accounts WHERE id = 12');
    const replay = await call(state, acceptInvitation, null, { body, events });
    assert.equal(replay.statusCode, 409);
    assert.equal(replay.body.token, undefined);
    assert.deepEqual(state.all('SELECT password, password_changed_at FROM accounts WHERE id = 12'), [account]);
    assertActivation(state, before, events);
});

test('đặt mật khẩu rồi gắn Google không kích hoạt lại hồ sơ hay tăng phiên bản cây lần hai', async t => {
    const state = fixture(t);
    const before = snapshot();
    const events = [];
    assert.equal((await call(state, acceptInvitation, null, { body, events })).statusCode, 200);
    await callback(t, events);
    assertActivation(state, before, events);
});

function withoutPerson(state) {
    state.sqlite.exec(`
        UPDATE accounts SET person_id = NULL, profile_completed = 1 WHERE id = 12;
        DROP TABLE account_clans;
        CREATE TABLE account_clans (id INTEGER PRIMARY KEY, account_id INT, clan_id INT, person_id INT,
            status TEXT, created_at TEXT, UNIQUE (account_id, clan_id));
    `);
}

test('Google nhận lời mời cho tài khoản cũ thiếu hồ sơ dù cờ hoàn thiện mặc định là 1', async t => {
    const state = fixture(t);
    withoutPerson(state);
    const before = snapshot();
    const first = await social();
    assert.equal(first.user.profile_completed, 0);
    assert.equal(first.user.clan_id, 3);
    assert.equal(first.treeClanId, null);
    assert.equal((await social()).user.profile_completed, 0);
    assert.deepEqual(state.all('SELECT status FROM invitations'), [{ status: 'accepted' }]);
    assert.deepEqual(snapshot(), before);
});

test('Google gắn tài khoản đã hoạt động không dùng lời mời và không báo đổi cây', async t => {
    const state = fixture(t);
    state.sqlite.exec("UPDATE accounts SET status = 'active' WHERE id = 12");
    const before = snapshot();
    const events = [];
    await callback(t, events);
    assert.deepEqual(state.all('SELECT status FROM invitations'), [{ status: 'pending' }]);
    assert.deepEqual(snapshot(), before);
    assert.deepEqual(events, []);
});

for (const mode of ['mật khẩu', 'Google']) {
    test(`${mode}: hết hạn lúc chờ khóa dòng họ không kích hoạt tài khoản cũ`, async t => {
        const state = fixture(t);
        const deadline = new Date('2030-01-01T12:00:00');
        t.mock.timers.enable({ apis: ['Date'], now: deadline.getTime() - 1000 });
        state.sqlite.exec("UPDATE invitations SET expires_at = '2030-01-01 12:00:00'");
        state.before = sql => {
            if (/FROM clans WHERE id =/.test(sql)) t.mock.timers.setTime(deadline.getTime());
        };
        const before = snapshot();
        const events = [];
        if (mode === 'Google') {
            const result = await social();
            assert.equal(result.token, undefined);
            assert.equal(result.accountDisabled, true);
            assert.equal(result.treeClanId, undefined);
        } else {
            const res = await call(state, acceptInvitation, null, { body, events });
            assert.equal(res.statusCode, 410);
            assert.equal(res.body.token, undefined);
        }
        assert.equal(Date.now(), deadline.getTime());
        assert.deepEqual(state.all('SELECT status, password FROM accounts WHERE id = 12'),
            [{ status: 'rejected', password: null }]);
        assert.deepEqual(state.all('SELECT accepted_at FROM invitations'), [{ accepted_at: null }]);
        assert.deepEqual(state.all('SELECT * FROM user_auth_providers'), []);
        assert.deepEqual(snapshot(), before);
        assert.deepEqual(events, []);
    });
}

function checkDuplicate(mode, clanId) {
    test(`${mode}: link trùng (họ ${clanId ?? 'chưa xác định'}) không đặt lại mật khẩu khi tài khoản đang chờ hoàn thiện hồ sơ`, async t => {
        const state = fixture(t);
        withoutPerson(state);
        state.sqlite.prepare("UPDATE invitations SET email = ' TK12@example.test ', clan_id = ?").run(clanId);
        const current = 'b'.repeat(40);
        const pending = { email, clan_id: clanId, status: 'pending', expires_at: '2099-01-01 00:00:00' };
        state.insert('invitations',
            { ...pending, clan_id: 7 },
            { ...pending, email: 'khac@example.test' },
            { ...pending, accepted_at: '2024-01-01 00:00:00' },
            { ...pending, expires_at: '2020-01-01 00:00:00' },
            { ...pending, token_hash: hashInviteToken(current), generation: 5 });
        const before = snapshot();
        const events = [];
        if (mode === 'Google') await callback(t, events);
        else {
            const res = await call(state, acceptInvitation, null, { body: { ...body, token: current }, events });
            assert.equal(res.statusCode, 200);
        }
        const account = () => state.all('SELECT password, password_changed_at, role_id FROM accounts WHERE id = 12');
        const initial = account();
        const replay = await call(state, acceptInvitation, null, { body, events });
        assert.equal(replay.statusCode, 409);
        assert.equal(replay.body.token, undefined);
        assert.deepEqual(account(), initial);
        assert.deepEqual(state.all('SELECT status FROM invitations ORDER BY id').map(row => row.status),
            ['revoked', 'pending', 'pending', 'pending', 'expired', 'accepted']);
        assert.deepEqual(snapshot(), before);
        assert.deepEqual(events, []);
    });
}

for (const mode of ['mật khẩu', 'Google']) {
    checkDuplicate(mode, 3);
    checkDuplicate(mode, null);
}

test('thu hồi lời mời trùng lỗi thì hoàn tác cả kích hoạt, lần thử lại chỉ báo cây một lần', async t => {
    t.mock.method(console, 'error', () => {});
    const state = fixture(t);
    state.insert('invitations', { email, clan_id: 3, status: 'pending', expires_at: '2099-01-01 00:00:00' });
    const events = [];
    const before = snapshot();
    state.fail = /^UPDATE invitations SET status = .*'revoked'/;
    assert.equal((await call(state, acceptInvitation, null, { body, events })).statusCode, 500);
    assert.deepEqual(state.all('SELECT status, password FROM accounts WHERE id = 12'),
        [{ status: 'rejected', password: null }]);
    assert.deepEqual(state.all('SELECT status, accepted_at FROM invitations'),
        Array(2).fill({ status: 'pending', accepted_at: null }));
    assert.deepEqual(events, []);
    assert.deepEqual(snapshot(), before);
    state.fail = null;
    assert.equal((await call(state, acceptInvitation, null, { body, events })).statusCode, 200);
    assert.deepEqual(state.all('SELECT status FROM invitations ORDER BY id'),
        [{ status: 'accepted' }, { status: 'revoked' }]);
    assert.deepEqual(events.map(event => event.room), ['clan_3']);
    assert.notEqual(getTreeRevision(3), before[3]);
    assert.equal(getTreeRevision(7), before[7]);
});

test('Google bỏ qua link trùng mới hơn đã hết hạn, chỉ kích hoạt và báo cây một lần bằng link còn hạn', async t => {
    const state = fixture(t);
    const expired = 'c'.repeat(40);
    state.insert('invitations', {
        email, clan_id: 3, status: 'pending', expires_at: '2020-01-01 00:00:00',
        token_hash: hashInviteToken(expired), role: 'manager',
    });
    const before = snapshot();
    const events = [];
    const retry = () => call(state, acceptInvitation, null, { body: { ...body, token: expired }, events });
    assert.equal((await retry()).statusCode, 410);
    assert.deepEqual(snapshot(), before);
    await callback(t, events);
    assert.equal((await retry()).statusCode, 410);
    assert.equal((await call(state, acceptInvitation, null, { body, events })).statusCode, 409);
    assert.deepEqual(state.all('SELECT status, role_id FROM accounts WHERE id = 12'), [{ status: 'active', role_id: 3 }]);
    assert.deepEqual(state.all('SELECT status FROM invitations ORDER BY id'),
        [{ status: 'accepted' }, { status: 'expired' }]);
    assertTreeActivation(before, events);
});

test('Google: ngày hết hạn lỗi ở họ khác không che mã còn hạn của hồ sơ cũ', async t => {
    const state = fixture(t);
    const invalid = 'd'.repeat(40);
    state.insert('invitations', {
        email, clan_id: 7, status: 'pending', expires_at: '2099-13-01 00:00:00',
        token_hash: hashInviteToken(invalid), role: 'manager',
    });
    const before = snapshot();
    const events = [];
    const replay = value => call(state, acceptInvitation, null, { body: { ...body, token: value }, events });
    assert.equal((await replay(invalid)).statusCode, 410);
    await callback(t, events);
    const saved = state.all('SELECT status, role_id, password, password_changed_at FROM accounts WHERE id = 12');
    assert.equal(saved[0].status, 'active');
    assert.equal(saved[0].role_id, 3);
    for (let i = 0; i < 2; i++) {
        await callback(t, events);
        assert.equal((await replay(invalid)).statusCode, 410);
        assert.equal((await replay(token)).statusCode, 409);
    }
    assert.deepEqual(state.all('SELECT status, role_id, password, password_changed_at FROM accounts WHERE id = 12'), saved);
    assert.deepEqual(state.all('SELECT clan_id FROM invitations WHERE accepted_at IS NOT NULL'), [{ clan_id: 3 }]);
    assertTreeActivation(before, events);
});

test('link trùng hết hạn trong lúc chờ khóa vẫn báo 410 sau khi kích hoạt bằng link còn hạn', async t => {
    const state = fixture(t);
    const deadline = new Date('2030-01-01T12:00:00').getTime();
    t.mock.timers.enable({ apis: ['Date'], now: deadline - 1000 });
    const duplicate = 'e'.repeat(40);
    state.insert('invitations', {
        email, clan_id: 3, status: 'pending', expires_at: '2030-01-01 12:00:00',
        token_hash: hashInviteToken(duplicate),
    });
    state.before = sql => {
        if (/FROM clans WHERE id =/.test(sql)) t.mock.timers.setTime(deadline);
    };
    const events = [];
    const before = snapshot();
    assert.equal((await call(state, acceptInvitation, null, { body, events })).statusCode, 200);
    assert.equal(Date.now(), deadline);
    const retry = await call(state, acceptInvitation, null, { body: { ...body, token: duplicate }, events });
    assert.equal(retry.statusCode, 410);
    assert.deepEqual(state.all('SELECT status FROM invitations ORDER BY id'),
        [{ status: 'accepted' }, { status: 'expired' }]);
    assertTreeActivation(before, events);
});

for (const [step, waitFor] of [
    ['đọc lời mời', /^SELECT .* FROM invitations/],
    ['thu hồi mã trùng', /^UPDATE invitations SET status = CASE/],
    ['gắn Google', /^INSERT INTO user_auth_providers/],
]) {
    test(`Google: mã mới hết hạn khi ${step}, mã còn hạn chỉ báo cây một lần`, async t => {
        const state = fixture(t);
        const deadline = new Date('2030-01-01T12:00:00').getTime();
        t.mock.timers.enable({ apis: ['Date'], now: deadline - 1000 });
        const expired = 'f'.repeat(40);
        state.insert('invitations', {
            email, clan_id: 3, status: 'pending', expires_at: '2030-01-01 12:00:00',
            token_hash: hashInviteToken(expired), role: 'manager',
        });
        state.before = sql => {
            if (waitFor.test(sql)) t.mock.timers.setTime(deadline);
        };
        const before = snapshot();
        const events = [];
        await callback(t, events);
        assert.equal(Date.now(), deadline);
        await callback(t, events);
        assert.deepEqual(state.all('SELECT status, role_id FROM accounts WHERE id = 12'), [{ status: 'active', role_id: 3 }]);
        assert.deepEqual(state.all('SELECT status FROM invitations ORDER BY id'), [{ status: 'accepted' }, { status: 'expired' }]);
        const retry = await call(state, acceptInvitation, null, { body: { ...body, token: expired }, events });
        assert.equal(retry.statusCode, 410);
        assert.equal(retry.body.message, 'Lời mời đã hết hạn.');
        assert.equal((await call(state, acceptInvitation, null, { body, events })).statusCode, 409);
        assertTreeActivation(before, events);
    });
}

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
