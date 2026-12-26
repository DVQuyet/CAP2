const test = require('node:test');
const assert = require('node:assert/strict');
const { getEventRecipients } = require('../src/modules/calendar/reminderRecipients');
const { createSqliteDb, seedTwoClans } = require('./helpers.sqliteDb');
const db = require('../src/config/db');

function setup(t) {
    t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-20T17:00:00Z') });
    const { query, getConnection } = db;
    const state = seedTwoClans(createSqliteDb());
    t.after(() => {
        Object.assign(db, { query, getConnection });
        state.sqlite.close();
    });
    state.sqlite.function('CONCAT_WS', { varargs: true }, (sep, ...values) => values.filter(Boolean).join(sep));
    return state;
}

const event = { visibility: 'global', creator_account_id: 12, clan_id: 3 };
const accounts = async input => (await getEventRecipients(input)).map(row => row.account_id).sort();

test('lịch riêng chỉ nhắc người tạo còn hoạt động dù không có mã họ', async (t) => {
    const state = setup(t);
    const own = { ...event, visibility: 'personal', clan_id: null };
    assert.deepEqual(await accounts(own), [12]);
    state.sqlite.exec("UPDATE accounts SET status = 'pending' WHERE id = 12");
    assert.deepEqual(await accounts(own), []);
});

test('lịch chung không gắn người loại tài khoản bị từ chối và thành viên họ khác', async (t) => {
    const state = setup(t);
    state.sqlite.exec("UPDATE accounts SET status = 'rejected' WHERE id = 13");
    assert.deepEqual(await accounts(event), [12, 20]);
});

function hiddenFamily(t) {
    const state = setup(t);
    state.insert('families', { id: 5, clan_id: 3, father_id: 120, mother_id: 113, visibility: 'managers' });
    // listClanRecipients xếp theo vai trò, tên rồi ID. Khi trùng tên, 12 đứng trước 13.
    state.sqlite.exec("UPDATE people SET display_name = 'Hà' WHERE id IN (112, 113)");
    return state;
}

const hidden = { ...event, person_id: 113 };

test('người tạo đứng trước không cấp quyền xem người ẩn cho thành viên kế tiếp',
    { todo: 'cache quyền của người tạo đang dùng chung cho cả vai trò' }, async t => {
        hiddenFamily(t);
        assert.deepEqual(await accounts(hidden), [12, 20]);
    });

test('người tạo đứng sau vẫn được nhận lịch của mình',
    { todo: 'cache từ thành viên trước đang loại cả người tạo' }, async t => {
        hiddenFamily(t);
        assert.deepEqual(await accounts({ ...hidden, creator_account_id: 13 }), [13, 20]);
    });

test('người còn xuất hiện ở liên kết con được tính khi gửi lịch chung', async t => {
    const state = hiddenFamily(t);
    state.insert('children', { family_id: 5, person_id: 113 });
    assert.deepEqual(await accounts(hidden), [12, 13, 20]);
});

test('thiếu họ trên lịch chung không được gửi rộng hoặc chuyển sang người tạo', async (t) => {
    const state = setup(t);
    state.fail = /./;
    assert.deepEqual(await accounts({ ...event, clan_id: null }), []);
});
