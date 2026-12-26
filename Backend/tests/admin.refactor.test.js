const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const admin = require('../src/modules/admin/admin.controller');

test('Đổi vai trò đồng bộ dòng họ, chỉ ngắt socket sau commit', async () => {
    const mock = createMockDb(sql => {
        if (/FROM accounts WHERE id/.test(sql)) return [[{ id: 7, role_id: 3, person_id: 12 }]];
        if (/FROM clans WHERE id/.test(sql)) return [[{ id: 5 }]];
        if (/FROM subscriptions/.test(sql)) return [[{ status: 'free', person_limit: 20, account_limit: 10 }]];
    });
    const disconnects = [];
    const res = mockRes();
    await admin.updateAccountAccess({
        params: { id: '7' }, user: { id: 1 }, body: { role_id: 2, clan_id: 5, first_name: 'An' },
        app: { locals: { disconnectAccount: id => disconnects.push([id, mock.calls.at(-1).sql]) } },
    }, res);
    assert.deepEqual(res.body, { success: true, message: 'Đã cập nhật tài khoản' });
    assert.deepEqual(disconnects, [[7, 'COMMIT']]);
    assert.equal(mock.find(/FROM accounts WHERE id/).length, 1);
    assert.deepEqual(mock.find(/^INSERT INTO account_clans/)[0].params, [7, 5, 12, null]);
});

test('Tự đổi quyền bị từ chối và hoàn tác cả thay đổi email', async () => {
    // Gửi lại đúng email đang dùng: admin tự đổi sang email khác bị chặn từ trước (xem member.emailChange.test.js).
    const mock = createMockDb(() => [[{ id: 1, role_id: 1, email: 'new@example.test' }]]);
    const res = mockRes();
    await admin.updateAccountAccess({
        params: { id: '1' }, user: { id: 1 }, body: { role_id: 2, email: 'new@example.test' },
    }, res);
    assert.equal(res.statusCode, 400);
    assert.deepEqual(res.body, { success: false, message: 'Không thể đổi quyền của chính mình' });
    assert.equal(mock.find(/^UPDATE accounts SET email/).length, 1);
    assert.equal(mock.calls.at(-1).sql, 'ROLLBACK');
});

test('Thống kê không có bảng gói dùng số dòng họ và phương án đếm ảnh từ posts', async () => {
    const fake = createMockDb(sql => {
        if (sql.includes('AS total_accounts')) {
            return [[{ total_accounts: '10', total_members: 8, total_clans: 2, total_events: 4, total_media: '3' }]];
        }
        if (sql.includes('AS member_count')) return [[{ clan_id: 1, member_count: '7' }]];
    });
    const res = mockRes();
    await admin.getDashboardStats({}, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.stats, { total_accounts: 10, total_members: 8, total_clans: 2, total_events: 4, total_media: 3 });
    assert.deepEqual(res.body.plan_distribution, [{ plan_name: 'Chưa cấu hình gói', plan_code: 'none', total: 2, percent: 100 }]);
    assert.deepEqual(res.body.top_clans_by_members, [{ clan_id: 1, member_count: 7 }]);
    assert.equal(res.body.monthly_clans.length, 12);
    assert.equal(res.body.monthly_accounts.length, 12);
    assert.equal(fake.find(/FROM posts WHERE image_url/).length, 1);
    assert.equal(fake.calls.length, 5);
});

test('Thống kê có gói giữ tỷ lệ, số liệu cảnh báo và dữ liệu ảnh', async () => {
    const fake = createMockDb(sql => {
        if (sql.includes('INFORMATION_SCHEMA')) return [['media_files', 'plans', 'subscriptions'].map(name => ({ name }))];
        if (sql.includes('AS total_accounts')) return [[{ total_clans: 3, total_media: 8 }]];
        if (sql.includes('GROUP BY plan_name')) return [[{ total: '1' }, { total: '2' }]];
        if (sql.includes('AS people_usage_percent')) return [[{ people_usage_percent: '84', account_usage_percent: 81 }]];
    });
    const res = mockRes();
    await admin.getDashboardStats({}, res);
    assert.deepEqual(res.body.plan_distribution.map(plan => plan.percent), [33, 67]);
    assert.equal(res.body.upgrade_alerts[0].max_usage_percent, 84);
    assert.equal(fake.find(/FROM media_files/).length, 1);
    assert.equal(fake.calls.length, 7);
});

test('Đổi tên dòng họ trùng trả 409, không ghi đè', async () => {
    const fake = createMockDb(() => [[{ id: 2, clan_name: 'Họ A' }]]);
    const res = mockRes();
    await admin.updateClan({ params: { clanId: '2' }, body: { name: 'Họ B' } }, res);
    assert.equal(res.statusCode, 409);
    assert.deepEqual(res.body, { success: false, message: 'Tên dòng họ này đã tồn tại' });
    assert.equal(fake.find(/^UPDATE/).length, 0);
});

test('Mở danh sách và công việc dòng họ chỉ đọc: không UPDATE hay đổi bảng events', async () => {
    const fake = createMockDb(() => [[{ id: 2 }]]);
    const res = mockRes();
    await admin.listClans({ query: {} }, res);
    await admin.getTasksByClan({ params: { clanId: '2' } }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(fake.find(/^UPDATE|(ALTER TABLE|SHOW COLUMNS FROM|ON) events/).map(call => call.sql), []);
});

test('Tạo dòng họ khi chưa có gói Free: vẫn báo rõ lý do như trước', async () => {
    createMockDb(sql => (sql.startsWith('INSERT INTO clans') ? [{ insertId: 9 }] : [[]]));
    const res = mockRes();
    await admin.createClan({ body: { clan_name: 'Họ Mới' } }, res);
    assert.equal(res.statusCode, 500);
    assert.deepEqual(res.body, { success: false, message: 'Khong tim thay goi Free dang hoat dong' });
});

test('Tạo quản lý với email đã có: hoàn tác hồ sơ người vừa ghi, trả 400', async () => {
    const pool = [];
    const fake = createMockDb(sql => {
        if (/FROM clans WHERE id/.test(sql)) return [[{ id: 5 }]];
        if (/^INSERT INTO accounts/.test(sql)) throw Object.assign(new Error('trùng'), { code: 'ER_DUP_ENTRY' });
        return [{ insertId: 12 }];
    });
    const db = require('../src/config/db');
    const { query } = db;
    db.query = (sql, params) => { if (/^\s*INSERT/.test(sql)) pool.push(sql); return query(sql, params); };
    const res = mockRes();
    await admin.createManagerAccount({
        body: { email: 'a@example.test', password: 'Matkhau4789!', first_name: 'An', clan_id: 5 },
    }, res);
    assert.equal(res.statusCode, 400);
    assert.deepEqual(pool, [], 'mọi lệnh ghi đi qua kết nối của transaction');
    assert.equal(fake.find(/^INSERT INTO people/).length, 1);
    assert.equal(fake.calls.at(-1).sql, 'ROLLBACK');
});
