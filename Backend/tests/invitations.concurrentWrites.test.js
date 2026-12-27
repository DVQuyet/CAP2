const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture, tokenOf, overlapAccepts, interruptRevocation } = require('./helpers.invitationConcurrency');
const db = require('../src/config/db');
const mail = require('../src/shared/utils/email');
const { getTreeRevision, bumpTreeRevision } = require('../src/modules/genealogy/treeRevision');

test('hai lượt cùng mã hết hạn khi ghi liên kết: hoàn tác tài khoản cũ, giữ phiên bản cây mới nhất', async t => {
    const { state, invite, accept, events, statuses } = fixture(t);
    const token = tokenOf(await invite());
    const deadline = new Date('2030-01-01T12:00:00').getTime();
    t.mock.timers.enable({ apis: ['Date'], now: deadline - 1000 });
    state.sqlite.exec("UPDATE invitations SET expires_at = '2030-01-01 12:00:00'");
    state.sqlite.exec('DELETE FROM account_clans WHERE account_id = 12');
    const before = state.all('SELECT * FROM accounts WHERE id = 12');
    const otherClan = getTreeRevision(7);
    const checkLock = await overlapAccepts(t, false);
    let concurrent;
    state.before = sql => {
        if (/^INSERT INTO account_clans/.test(sql)) {
            concurrent = bumpTreeRevision(3);
            t.mock.timers.setTime(deadline);
        }
    };
    const results = await Promise.all([accept(token), accept(token, 'Matkhau5298!')]);
    checkLock();
    assert.ok(concurrent);
    assert.deepEqual(results.map(res => res.statusCode), [410, 410]);
    assert.ok(results.every(res => !res.body.token));
    assert.equal(state.sqlite.isTransaction, false);
    assert.equal((await accept(token)).statusCode, 410);
    assert.deepEqual(statuses(), ['expired']);
    assert.deepEqual(state.all('SELECT * FROM accounts WHERE id = 12'), before);
    assert.deepEqual(state.all('SELECT * FROM account_clans WHERE account_id = 12'), []);
    assert.deepEqual(events, []);
    assert.equal(getTreeRevision(3), concurrent.revision);
    assert.equal(getTreeRevision(7), otherClan);

    state.before = null;
    const replacement = tokenOf(await invite());
    assert.equal((await accept(replacement)).statusCode, 200);
    assert.equal((await accept(token)).statusCode, 410);
    assert.deepEqual(statuses(), ['expired', 'accepted']);
    assert.deepEqual(events.map(e => [e.room, e.data.previous_revision, e.data.revision]),
        [['clan_3', concurrent.revision, getTreeRevision(3)]]);
});

test('Google không ghi được liên kết: lượt mật khẩu đang chờ nối tiếp đúng phiên bản cây', async t => {
    const { handleSocialLogin } = require('../src/modules/auth/socialAuth.service');
    const { state, invite, accept, events, statuses } = fixture(t);
    const token = tokenOf(await invite());
    state.sqlite.exec(`
        CREATE TABLE user_auth_providers (user_id INT, provider TEXT, provider_id TEXT, provider_email TEXT,
            avatar_url TEXT, updated_at TEXT, UNIQUE (provider, provider_id));
        CREATE TRIGGER skip_provider BEFORE INSERT ON user_auth_providers BEGIN SELECT RAISE(IGNORE); END;
    `);
    const otherClan = getTreeRevision(7);
    const blocked = Promise.withResolvers();
    const checkLock = await overlapAccepts(t, false, blocked.resolve);
    let waiting, concurrent;
    state.before = async sql => {
        if (/^INSERT INTO user_auth_providers/.test(sql)) {
            concurrent = bumpTreeRevision(3);
            waiting = accept(token);
            await blocked.promise;
        }
    };
    const social = handleSocialLogin({
        provider: 'google', providerId: '123', email: 'tk12@example.test', emailVerified: true,
    });
    await assert.rejects(social, { code: 'INVITATION_PROVIDER_WRITE_FAILED' });
    const winner = await waiting;
    checkLock();
    assert.equal(winner.statusCode, 200);
    assert.equal(winner.body.user.id, 12);
    assert.equal((await accept(token)).statusCode, 409);
    assert.deepEqual(statuses(), ['accepted']);
    assert.deepEqual(state.all('SELECT * FROM user_auth_providers'), []);
    assert.deepEqual(state.all('SELECT * FROM notifications'), []);
    assert.deepEqual(events.map(e => [e.room, e.data.previous_revision, e.data.revision]),
        [['clan_3', concurrent.revision, getTreeRevision(3)]]);
    assert.equal(getTreeRevision(7), otherClan);
});

test('hai lượt tạo tài khoản: INSERT bị bỏ qua không dùng lại id hồ sơ khác hay báo nhầm cây', async t => {
    const { state, invite, accept, statuses, events } = fixture(t);
    const token = tokenOf(await invite());
    // SQLite trả lastInsertRowid của lần ghi trước nếu trigger bỏ qua INSERT.
    state.sqlite.exec(`
        UPDATE invitations SET clan_id = NULL;
        UPDATE accounts SET email = 'old@example.test' WHERE id = 12;
        INSERT INTO people (id, clan_id) VALUES (190, 7);
        INSERT INTO accounts (id, email, person_id) VALUES (90, 'other@example.test', 190);
        CREATE TRIGGER skip_new BEFORE INSERT ON accounts BEGIN SELECT RAISE(IGNORE); END;
    `);
    const other = state.all('SELECT * FROM accounts WHERE id = 90');
    const before = getTreeRevision(3);
    const checkLock = await overlapAccepts(t, false);
    t.mock.method(console, 'error', () => {});
    let concurrent;
    state.before = sql => {
        if (!/^INSERT INTO accounts/.test(sql)) return;
        if (!concurrent) concurrent = bumpTreeRevision(7);
        else state.sqlite.exec('DROP TRIGGER skip_new');
    };
    const [first, second] = await Promise.all([accept(token), accept(token, 'Matkhau5298!')]);
    checkLock();
    assert.equal(first.statusCode, 500);
    assert.equal(first.body.token, undefined);
    assert.equal(second.statusCode, 200);
    const [created] = state.all("SELECT * FROM accounts WHERE email = 'tk12@example.test'");
    assert.equal(second.body.user.id, created.id);
    assert.equal(second.body.next, '/complete-profile');
    assert.ok(await require('bcryptjs').compare('Matkhau5298!', created.password));
    assert.equal((await accept(token)).statusCode, 409);
    assert.deepEqual(statuses(), ['accepted']);
    assert.deepEqual(state.all('SELECT * FROM accounts WHERE id = 90'), other);
    assert.deepEqual(events, []);
    assert.deepEqual([getTreeRevision(3), getTreeRevision(7)], [before, concurrent.revision]);
});

for (const status of ['active', 'pending']) {
    test(`tài khoản ${status} vừa được tạo khi chờ khóa họ: báo xung đột và để lượt sau đọc lại`, async t => {
        const { state, invite, accept, statuses, events } = fixture(t);
        const token = tokenOf(await invite());
        state.sqlite.prepare("UPDATE accounts SET email = 'tk12@example.test', status = ? WHERE id = 12").run(status);
        const accounts = () => state.all('SELECT * FROM accounts WHERE id = 12');
        const before = accounts();
        const revisions = () => [getTreeRevision(3), getTreeRevision(7)];
        const initial = revisions();
        const connection = await db.getConnection();
        const query = connection.query;
        let collided = false;
        // Lần đọc đầu chưa thấy tài khoản. Khi INSERT thì email đã có, dịch lỗi UNIQUE sang mã MySQL.
        connection.query = async (sql, params) => {
            if (/FROM accounts WHERE LOWER\(TRIM\(email\)\)/.test(sql)) return [[]];
            try {
                return await query(sql, params);
            } catch (error) {
                if (!/UNIQUE constraint failed: accounts.email/.test(error.message)) throw error;
                collided = true;
                throw Object.assign(error, { code: 'ER_DUP_ENTRY' });
            }
        };
        t.mock.method(db, 'getConnection', async () => connection, { times: 1 });
        const conflict = await accept(token);
        assert.equal(collided, true);
        assert.equal(conflict.statusCode, 409);
        assert.equal(conflict.body.token, undefined);
        assert.equal(state.sqlite.isTransaction, false);
        assert.deepEqual(accounts(), before);
        assert.deepEqual(statuses(), ['pending']);
        assert.deepEqual(revisions(), initial);
        assert.deepEqual(events, []);

        const retry = await accept(token);
        assert.equal(retry.statusCode, status === 'active' ? 409 : 200);
        if (status === 'active') {
            assert.deepEqual(accounts(), before);
            assert.deepEqual(statuses(), ['pending']);
            assert.deepEqual(revisions(), initial);
            assert.deepEqual(events, []);
        } else {
            assert.equal(retry.body.user.id, 12);
            const saved = accounts();
            assert.equal((await accept(token)).statusCode, 409);
            assert.deepEqual(accounts(), saved);
            assert.deepEqual(statuses(), ['accepted']);
            assert.deepEqual(events.map(e => [e.room, e.data.previous_revision, e.data.revision]),
                [['clan_3', initial[0], getTreeRevision(3)]]);
            assert.equal(getTreeRevision(7), initial[1]);
        }
    });
}

for (const action of ['nhận', 'mời lại']) {
    test(`${action} sau khóa chéo: email vừa trùng với tài khoản cũ có khoảng trắng`, async t => {
        const { state, invite, accept, statuses, events } = fixture(t);
        const token = tokenOf(await invite());
        const run = action === 'nhận' ? () => accept(token) : invite;
        const before = [getTreeRevision(3), getTreeRevision(7)];
        const accounts = () => state.all('SELECT * FROM accounts WHERE id IN (12, 90) ORDER BY id');
        let saved;
        interruptRevocation(state, async () => {
            state.insert('accounts', { id: 90, email: 'tk12@example.test', status: 'active' });
            saved = accounts();
        });
        const conflict = await run();
        assert.equal(saved.length, 2);
        assert.equal(conflict.statusCode, 409);
        assert.equal(conflict.body.code, 'AMBIGUOUS_ACCOUNT_EMAIL');
        const retry = await run();
        assert.equal(retry.statusCode, 409);
        assert.deepEqual(retry.body, conflict.body);
        assert.deepEqual(statuses(), ['pending']);
        assert.deepEqual(accounts(), saved);
        assert.deepEqual(events, []);
        assert.deepEqual([getTreeRevision(3), getTreeRevision(7)], before);

        state.sqlite.exec("UPDATE accounts SET email = 'other@example.test' WHERE id = 90");
        const other = 'b'.repeat(40);
        const { hashInviteToken } = require('../src/modules/invitations/invitation.service');
        state.insert('invitations', {
            email: ' TK12@example.test ', token_hash: hashInviteToken(other), clan_id: 3,
            status: 'pending', expires_at: '2099-01-01 00:00:00',
        });
        // Sau khi sửa email, thử hai mã cùng lúc, đảo thứ tự để mỗi dạng email đều có thể thắng.
        const [first, second] = action === 'nhận' ? [token, other] : [other, token];
        const checkLock = await overlapAccepts(t, false);
        const [winner, loser] = await Promise.all([accept(first), accept(second, 'Matkhau5298!')]);
        checkLock();
        assert.equal(winner.statusCode, 200);
        assert.equal(winner.body.user.id, 12);
        assert.equal(loser.statusCode, 409);
        assert.match(loser.body.message, /thu hồi/);
        assert.equal(loser.body.token, undefined);
        const activated = accounts();
        assert.deepEqual((await accept(second)).body, loser.body);
        assert.equal((await accept(first)).statusCode, 409);
        assert.deepEqual(accounts(), activated);
        assert.deepEqual(statuses(), first === token ? ['accepted', 'revoked'] : ['revoked', 'accepted']);
        assert.deepEqual(events.map(e => [e.room, e.data.previous_revision, e.data.revision]),
            [['clan_3', before[0], getTreeRevision(3)]]);
        assert.equal(getTreeRevision(7), before[1]);
    });
}

for (const duplicate of [false, true]) {
    test(`mời lại chờ thu hồi link: thấy tài khoản vừa hoạt động (trùng email cũ: ${duplicate}) trước khi gửi`, async t => {
        const { state, invite, statuses, events } = fixture(t);
        await invite();
        if (!duplicate) state.sqlite.exec("UPDATE accounts SET email = 'other@example.test' WHERE id = 12");
        state.insert('accounts', { id: 90, email: 'tk12@example.test', status: 'active' });
        const connection = await db.getConnection();
        const query = connection.query;
        let waited = false;
        // Tài khoản 90 chỉ hiện sau khi giao dịch khác nhả khóa lời mời.
        connection.query = async (sql, params) => {
            if (/UPDATE invitations\s+SET status = CASE/.test(sql)) waited = true;
            if (!waited && /FROM accounts WHERE LOWER\(TRIM\(email\)\)/.test(sql)) {
                return [duplicate ? [{ status: 'pending' }] : []];
            }
            return query(sql, params);
        };
        t.mock.method(db, 'getConnection', async () => connection, { times: 1 });
        mail.isSmtpConfigured.mock.mockImplementation(() => true);
        const sent = t.mock.method(mail, 'sendMail', async () => {});
        const before = getTreeRevision(3);
        const conflict = await invite();
        assert.equal(waited, true);
        assert.equal(conflict.statusCode, 409);
        assert.equal(conflict.body.code, duplicate ? 'AMBIGUOUS_ACCOUNT_EMAIL' : undefined);
        assert.deepEqual((await invite()).body, conflict.body);
        assert.equal(sent.mock.callCount(), 0);
        assert.deepEqual(statuses(), ['pending']);
        assert.deepEqual(events, []);
        assert.equal(getTreeRevision(3), before);
    });
}

for (const acceptedEarly of [false, true]) {
    test(`SMTP cũ báo lỗi sau khi tạo lại: giữ mã mới ${acceptedEarly ? 'đã nhận' : 'đang chờ'} và chỉ đổi cây một lần`, async t => {
        const { state, invite, accept, statuses, events } = fixture(t);
        const before = [getTreeRevision(3), getTreeRevision(7)];
        const tokens = [];
        let replacement, early;
        t.mock.method(console, 'error', () => {});
        mail.isSmtpConfigured.mock.mockImplementation(() => true);
        t.mock.method(mail, 'sendMail', async ({ text }) => {
            tokens.push(text.match(/[?&]token=([a-f0-9]+)/)?.[1]);
            if (tokens.length === 1) {
                replacement = await invite();
                if (acceptedEarly) early = await accept(tokens[1]);
                throw new Error('SMTP timeout');
            }
        });
        const failed = await invite();
        assert.equal(failed.statusCode, 502);
        assert.equal(failed.body.invite_link, undefined);
        assert.equal(replacement.statusCode, 201);
        assert.equal(tokens.length, 2);
        assert.ok(tokens[0] && tokens[1] && tokens[0] !== tokens[1]);
        assert.deepEqual(statuses(), ['revoked', acceptedEarly ? 'accepted' : 'pending']);
        assert.equal((await accept(tokens[0])).statusCode, 409);
        if (!acceptedEarly) {
            assert.deepEqual(events, []);
            assert.deepEqual([getTreeRevision(3), getTreeRevision(7)], before);
        }
        const accepted = early || await accept(tokens[1]);
        assert.equal(accepted.statusCode, 200);
        assert.equal(accepted.body.user.id, 12);
        const saved = state.all('SELECT * FROM accounts WHERE id = 12');
        for (const token of [tokens[1], tokens[0], tokens[1]]) {
            assert.equal((await accept(token, 'DoiMatKhau548!')).statusCode, 409);
        }
        assert.equal((await invite()).statusCode, 409);
        assert.deepEqual(statuses(), ['revoked', 'accepted']);
        assert.deepEqual(state.all('SELECT * FROM accounts WHERE id = 12'), saved);
        assert.deepEqual(events.map(event => event.room), ['clan_3']);
        assert.equal(events[0].data.previous_revision, before[0]);
        assert.equal(events[0].data.revision, getTreeRevision(3));
        assert.notEqual(getTreeRevision(3), before[0]);
        assert.equal(getTreeRevision(7), before[1]);
    });
}
