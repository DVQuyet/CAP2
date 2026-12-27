// Tạo lời mời: thu hồi lời mời cũ và tạo mới trong một transaction; gửi thư lỗi thì lời mời không còn hiệu lực.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const mail = require('../src/shared/utils/email');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const invitation = require('../src/modules/invitations/invitation.controller');

const EMAIL = 'moi@example.test';
const statuses = (state) => state.all('SELECT status FROM invitations ORDER BY id').map((row) => row.status);
const invite = (state) => call(state, invitation.createInvitation, 20, { body: { email: EMAIL, role: 'member', generation: 2 } });

function setup(t, sendMail) {
    t.mock.method(mail, 'isSmtpConfigured', () => true);
    t.mock.method(mail, 'sendMail', sendMail);
    t.mock.method(console, 'error', () => {});
    return seedTwoClans(createSqliteDb());
}

test('mời lại: lời mời cũ bị thu hồi, chỉ còn một lời mời hiệu lực', async (t) => {
    const state = setup(t, async () => {});
    assert.equal((await invite(state)).statusCode, 201);
    assert.equal((await invite(state)).statusCode, 201);
    assert.deepEqual(statuses(state), ['revoked', 'pending']);
});

test('ghi lời mời mới hỏng thì lời mời cũ vẫn còn hiệu lực', async (t) => {
    const state = setup(t, async () => {});
    await invite(state);
    state.fail = /^INSERT INTO invitations/;
    assert.equal((await invite(state)).statusCode, 500);
    assert.deepEqual(statuses(state), ['pending']);
});

test('gửi thư lỗi: báo lỗi rõ và không để lại lời mời đang chờ', async (t) => {
    const state = setup(t, async () => { throw new Error('SMTP down'); });
    const res = await invite(state);
    assert.equal(res.statusCode, 502);
    assert.equal(res.body.code, 'INVITE_EMAIL_FAILED');
    assert.equal(res.body.invite_link, undefined);
    assert.deepEqual(statuses(state), ['revoked']);
});

test('tài khoản vừa kích hoạt trước khi lấy khóa dòng họ thì không phát thêm link hoặc gửi thư', async t => {
    const sent = [];
    const state = setup(t, async message => sent.push(message));
    t.after(() => state.sqlite.close());
    state.insert('accounts', { id: 80, email: ' MOI@example.test ', status: 'pending', profile_completed: 0 });
    state.insert('invitations', { email: EMAIL, clan_id: 3, status: 'pending', expires_at: '2099-01-01 00:00:00' });
    // Mô phỏng giao dịch nhận link cũ vừa commit trong lúc yêu cầu mời lại đang xử lý.
    state.before = sql => {
        if (/^SET TRANSACTION/.test(sql)) {
            state.sqlite.exec(`
                UPDATE accounts SET status = 'active' WHERE id = 80;
                UPDATE invitations SET status = 'accepted', accepted_at = CURRENT_TIMESTAMP WHERE id = 1;
            `);
        }
    };
    const res = await invite(state);
    assert.equal(res.statusCode, 409);
    assert.deepEqual(statuses(state), ['accepted']);
    assert.equal(sent.length, 0);
    assert.equal(state.sqlite.isTransaction, false);
});

test('họ đã bị xóa trước khi khóa thì không thu hồi link cũ hay gửi thư mới', async t => {
    const sent = [];
    const state = setup(t, async message => sent.push(message));
    t.after(() => state.sqlite.close());
    state.insert('invitations', { email: EMAIL, clan_id: 3, status: 'pending', expires_at: '2099-01-01 00:00:00' });
    state.before = sql => {
        if (/^SET TRANSACTION/.test(sql)) state.sqlite.exec('DELETE FROM clans WHERE id = 3');
    };
    const res = await invite(state);
    assert.equal(res.statusCode, 400);
    assert.deepEqual(statuses(state), ['pending']);
    assert.equal(sent.length, 0);
    assert.equal(state.sqlite.isTransaction, false);
});

test('mời lại khi link cũ vừa hết hạn trong lúc chờ khóa vẫn giữ trạng thái hết hạn', async t => {
    const state = setup(t, async () => {});
    t.after(() => state.sqlite.close());
    const deadline = new Date('2030-01-01T12:00:00').getTime();
    t.mock.timers.enable({ apis: ['Date'], now: deadline - 1000 });
    state.insert('invitations', { email: EMAIL, clan_id: 3, status: 'pending', expires_at: '2030-01-01 12:00:00' });
    state.before = sql => {
        if (/^SET TRANSACTION/.test(sql)) t.mock.timers.setTime(deadline);
    };
    assert.equal((await invite(state)).statusCode, 201);
    assert.equal(Date.now(), deadline);
    assert.deepEqual(statuses(state), ['expired', 'pending']);
});

test('lỗi gửi thư sau hạn không biến link hết hạn thành link bị thu hồi', async t => {
    const state = setup(t, async () => {
        state.sqlite.exec("UPDATE invitations SET expires_at = '2020-01-01 00:00:00'");
        throw new Error('SMTP timeout');
    });
    t.after(() => state.sqlite.close());
    const res = await invite(state);
    assert.equal(res.statusCode, 502);
    assert.deepEqual(statuses(state), ['expired']);
    assert.doesNotMatch(res.body.message, /đã được thu hồi/);
});

test('lỗi gửi thư khi lời mời đã được nhận không báo nhầm đã thu hồi', async t => {
    const state = setup(t, async () => {
        state.sqlite.exec("UPDATE invitations SET status = 'accepted', accepted_at = CURRENT_TIMESTAMP");
        throw new Error('SMTP timeout');
    });
    t.after(() => state.sqlite.close());
    const res = await invite(state);
    assert.equal(res.statusCode, 502);
    assert.deepEqual(statuses(state), ['accepted']);
    assert.doesNotMatch(res.body.message, /đã được thu hồi/);
    assert.equal(res.body.invite_link, undefined);
});

test('gửi thư và thu hồi cùng lỗi phải cảnh báo lời mời có thể còn hiệu lực', async t => {
    const state = setup(t, async () => {
        state.fail = /^UPDATE invitations/;
        throw new Error('SMTP down');
    });
    t.after(() => state.sqlite.close());
    const res = await invite(state);
    assert.equal(res.statusCode, 502);
    assert.equal(res.body.code, 'INVITE_EMAIL_FAILED');
    assert.deepEqual(statuses(state), ['pending']);
    assert.match(res.body.message, /có thể vẫn còn hiệu lực/);
    assert.equal(res.body.invite_link, undefined);
});

test('mời lại khi thư đầu chưa gửi xong: phản hồi đầu chỉ đúng link đã thu hồi', async t => {
    let second;
    let sent = 0;
    const state = setup(t, async () => {
        if (++sent === 1) second = await invite(state);
    });
    t.after(() => state.sqlite.close());
    const first = await invite(state);
    assert.equal(first.statusCode, 201);
    assert.equal(second.statusCode, 201);
    assert.deepEqual(statuses(state), ['revoked', 'pending']);
    assert.equal(second.body.invitation.status, 'pending');
    assert.equal(first.body.invitation.status, 'revoked');
    assert.match(first.body.message, /đã bị thu hồi/);
    assert.equal(first.body.invite_link, undefined);
});

for (const [status, change, message] of [
    ['accepted', 'accepted_at = CURRENT_TIMESTAMP', /đã được sử dụng/],
    ['expired', "expires_at = '2020-01-01 00:00:00'", /đã hết hạn/],
]) {
    test(`gửi thư xong khi link đã chuyển sang ${status} thì không báo đang chờ`, async t => {
        const state = setup(t, async () => state.sqlite.exec(`UPDATE invitations SET ${change}`));
        t.after(() => state.sqlite.close());
        const res = await invite(state);
        assert.equal(res.statusCode, 201);
        assert.equal(res.body.invitation.status, status);
        assert.match(res.body.message, message);
        assert.equal(res.body.invite_link, undefined);
    });
}

test('đọc trạng thái lỗi sau khi đã gửi thư không thu hồi link hoặc báo gửi thất bại', async t => {
    const state = setup(t, async () => { state.fail = /^SELECT .* FROM invitations/; });
    t.after(() => state.sqlite.close());
    const res = await invite(state);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.invitation.status, null);
    assert.match(res.body.message, /kiểm tra lại trạng thái/);
    assert.deepEqual(statuses(state), ['pending']);
    assert.equal(res.body.invite_link, undefined);
});

test('mời lại không trừ thời gian chờ thu hồi link cũ vào thời hạn link mới', async t => {
    const state = setup(t, async () => {});
    t.after(() => state.sqlite.close());
    const start = new Date('2030-01-01T12:00:00').getTime();
    t.mock.timers.enable({ apis: ['Date'], now: start });
    const first = await invite(state);
    const delay = 30000;
    state.before = sql => {
        if (/^UPDATE invitations SET status = CASE/.test(sql)) t.mock.timers.setTime(start + delay);
    };
    const second = await invite(state);
    assert.equal(Date.now(), start + delay);
    assert.equal(second.statusCode, 201);
    assert.deepEqual(statuses(state), ['revoked', 'pending']);
    const expires = second.body.invitation.expires_at;
    assert.equal(expires.getTime() - first.body.invitation.expires_at.getTime(), delay);
    const [row] = state.all('SELECT expires_at FROM invitations WHERE id = 2');
    assert.equal(new Date(row.expires_at).getTime(), expires.getTime());
});

test('mời lại: bỏ qua INSERT phải giữ mã cũ và không gửi thư cho mã chưa lưu', async t => {
    const sent = [];
    const state = setup(t, async message => sent.push(message));
    t.after(() => state.sqlite.close());
    assert.equal((await invite(state)).statusCode, 201);
    const before = state.all('SELECT * FROM invitations');
    state.sqlite.exec(`
        CREATE TRIGGER skip_insert BEFORE INSERT ON invitations
        BEGIN SELECT RAISE(IGNORE); END;
    `);
    const failed = await invite(state);
    assert.equal(failed.statusCode, 500);
    assert.equal(failed.body.invite_link, undefined);
    assert.equal(sent.length, 1);
    assert.equal(state.sqlite.isTransaction, false);
    assert.deepEqual(state.all('SELECT * FROM invitations'), before);

    state.sqlite.exec('DROP TRIGGER skip_insert');
    assert.equal((await invite(state)).statusCode, 201);
    assert.deepEqual(statuses(state), ['revoked', 'pending']);
    assert.equal(sent.length, 2);
});

test('mời lại: bỏ sót một mã trùng phải hoàn tác cả lượt thu hồi', async t => {
    const sent = [];
    const state = setup(t, async message => sent.push(message));
    t.after(() => state.sqlite.close());
    for (const email of [EMAIL, ' MOI@example.test ']) {
        state.insert('invitations', { email, clan_id: 3, status: 'pending', expires_at: '2099-01-01 00:00:00' });
    }
    state.sqlite.exec(`
        CREATE TRIGGER skip_second BEFORE UPDATE OF status ON invitations
        WHEN NEW.status = 'revoked' AND OLD.id = 2
        BEGIN SELECT RAISE(IGNORE); END;
    `);
    const failed = await invite(state);
    assert.equal(failed.statusCode, 500);
    assert.equal(sent.length, 0);
    assert.deepEqual(statuses(state), ['pending', 'pending']);
    assert.equal(state.sqlite.isTransaction, false);

    state.sqlite.exec('DROP TRIGGER skip_second');
    assert.equal((await invite(state)).statusCode, 201);
    assert.deepEqual(statuses(state), ['revoked', 'revoked', 'pending']);
    assert.equal(sent.length, 1);
});

test('mời lại: xét hạn sau khi chờ khóa các mã trùng cùng họ', async t => {
    const state = setup(t, async () => {});
    t.after(() => state.sqlite.close());
    const deadline = new Date('2030-01-01T12:00:00').getTime();
    t.mock.timers.enable({ apis: ['Date'], now: deadline - 1000 });
    for (const expires_at of ['2030-01-01 12:00:00', '2030-01-01 12:00:01']) {
        state.insert('invitations', { email: EMAIL, clan_id: 3, status: 'pending', expires_at });
    }
    state.before = sql => {
        if (/^SELECT id FROM invitations WHERE LOWER/.test(sql)) t.mock.timers.setTime(deadline);
    };
    assert.equal((await invite(state)).statusCode, 201);
    assert.deepEqual(statuses(state), ['expired', 'revoked', 'pending']);
});

for (const [scenario, expires] of [
    ['thiếu tháng', '2031-00-01 00:00:00'],
    ['vừa qua hạn khi chờ khóa', '2030-01-01 12:00:00'],
]) {
    test(`SMTP thất bại: mã ${scenario} vẫn là hết hạn sau khi tạo lại`, async t => {
        const deadline = new Date('2030-01-01T12:00:00').getTime();
        t.mock.timers.enable({ apis: ['Date'], now: deadline - 1000 });
        let attempts = 0;
        const state = setup(t, async () => {
            if (++attempts > 1) return;
            state.sqlite.prepare('UPDATE invitations SET expires_at = ?').run(expires);
            // Lệnh đầu tiên chạm vào mã sau lỗi gửi thư phải đợi giao dịch khác.
            state.before = sql => {
                if (/^(UPDATE invitations|SELECT .* FROM invitations)/.test(sql)) {
                    t.mock.timers.setTime(deadline);
                    state.before = null;
                }
            };
            throw new Error('SMTP timeout');
        });
        t.after(() => state.sqlite.close());
        assert.equal((await invite(state)).statusCode, 502);
        assert.equal(Date.now(), deadline);
        assert.deepEqual(statuses(state), ['expired']);
        assert.equal((await invite(state)).statusCode, 201);
        assert.deepEqual(statuses(state), ['expired', 'pending']);
        assert.equal(attempts, 2);
    });
}

test('SMTP lỗi và ghi thu hồi bị bỏ qua: cảnh báo mã còn hiệu lực cho tới khi mời lại', async t => {
    let attempts = 0;
    const state = setup(t, async () => {
        if (++attempts !== 1) return;
        state.sqlite.exec(`
            CREATE TRIGGER skip_delivery_revoke BEFORE UPDATE OF status ON invitations
            WHEN NEW.status = 'revoked'
            BEGIN SELECT RAISE(IGNORE); END;
        `);
        throw new Error('SMTP timeout');
    });
    t.after(() => state.sqlite.close());
    const res = await invite(state);
    assert.equal(res.statusCode, 502);
    assert.equal(res.body.invite_link, undefined);
    assert.deepEqual(statuses(state), ['pending']);
    assert.equal(state.sqlite.isTransaction, false);
    assert.match(res.body.message, /có thể vẫn còn hiệu lực/);

    state.sqlite.exec('DROP TRIGGER skip_delivery_revoke');
    assert.equal((await invite(state)).statusCode, 201);
    assert.deepEqual(statuses(state), ['revoked', 'pending']);
    assert.equal(attempts, 2);
});
