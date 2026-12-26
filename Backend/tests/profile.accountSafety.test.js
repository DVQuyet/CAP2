process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const me = require('../src/modules/me/me.controller');
const member = require('../src/modules/member/memberProfile.controller');

const account = {
    id: 31, account_id: 31, role_id: 3, status: 'active', email: 'mai@example.org',
    person_id: 22, account_person_id: 22, clan_id: 5, generation: 7, gender: 2, display_name: 'Đỗ Mai',
};
const user = { id: 31, role_id: 3, invite_generation: 2 };
const PASSWORD = 'Dung#Mat-Khau-2026';
const passwordHash = require('bcryptjs').hashSync(PASSWORD, 4);
function fixture(existing = true, completed = 1) {
    return createMockDb(sql => {
        if (/FROM accounts WHERE id .*FOR UPDATE/.test(sql)) return [[{ ...account, person_id: existing ? 22 : null, profile_completed: completed }]];
        if (/FROM accounts a LEFT JOIN/.test(sql)) return [[account]];
        if (/^SELECT password FROM accounts/.test(sql)) return [[{ password: passwordHash }]];
        if (/FROM account_clans/.test(sql)) return [[{ clan_id: 5 }]];
        if (/FROM clans WHERE/.test(sql)) return [[{ id: 5 }]];
        if (/FROM subscriptions/.test(sql)) return [[{ status: 'free', person_limit: 20, account_limit: 10 }]];
        if (/FROM people WHERE id/.test(sql)) return [[{ ...account, id: 22 }]];
        if (/^INSERT INTO people/.test(sql)) return [{ insertId: 22 }];
        if (/FROM people p WHERE p.clan_id/.test(sql)) {
            const rows = [{ id: 1 }, { id: 2 }, { id: 3 }];
            const filtersPending = /NOT EXISTS \(SELECT 1 FROM accounts .*person_id = p.id AND .*status = 'pending'/i.test(sql);
            return [filtersPending ? rows.slice(1) : rows];
        }
        return [[]];
    });
}

test('hoàn thiện hồ sơ có sẵn không đặt lại đời hay xóa dữ liệu thiếu', async () => {
    const mock = fixture();
    const res = mockRes();
    await me.updateMyProfile({ user, body: { full_name: 'Đỗ Mai', gender: '2', phone: ' 123 ' } }, res);
    assert.equal(res.statusCode, 200);
    const [update] = mock.find(/^UPDATE people/);
    assert.doesNotMatch(update.sql, /generation|address|birth_date|hometown|avatar_url|bio/);
    assert.ok(update.params.includes('123'));
    assert.equal(res.body.profile.generation, 7);
});

test('chỉ gửi địa chỉ khi sửa hồ sơ không bắt nhập lại tên và giới tính', async () => {
    const mock = fixture();
    const res = mockRes();
    await me.updateMyProfile({ user, body: { address: ' Hà Nội ' } }, res);
    assert.equal(res.statusCode, 200);
    const [update] = mock.find(/^UPDATE people/);
    assert.deepEqual(update.params, ['Hà Nội', 22]);
    assert.equal(res.body.profile.gender, 2);
});

test('tạo hồ sơ mới vẫn lấy đời từ lời mời, vẫn yêu cầu đủ tên và giới tính', async () => {
    const mock = fixture(false);
    const res = mockRes();
    await me.updateMyProfile({ user, body: { phone: '123' } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(mock.find(/^INSERT INTO people/).length, 0);
    await me.updateMyProfile({ user, body: { full_name: 'Đỗ Mai', gender: '2', generation: 9 } }, mockRes());
    assert.equal(mock.find(/^INSERT INTO people/)[0].params.at(-1), 2);
});

test('member sửa quê quán không thể tự đổi đời hay ghi đè tên', async () => {
    const mock = fixture();
    const res = mockRes();
    await member.updateProfile({ user, body: { hometown: 'Huế', generation: 99 } }, res);
    assert.equal(res.statusCode, 200);
    const [update] = mock.find(/^UPDATE people/);
    assert.doesNotMatch(update.sql, /generation|surname|first_name|middle_name|display_name/);
    assert.deepEqual(update.params, ['Huế', 22]);
    assert.equal(res.body.profile.generation, 7);
});

test('lọc người có tài khoản pending trước tìm kiếm và giới hạn danh sách', async () => {
    const mock = fixture();
    const res = mockRes();
    await me.listContextPeople({ user, query: { search: 'Mai', limit: 2 } }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.people.map(p => p.id), [2, 3]);
    const [list] = mock.find(/FROM people p WHERE p.clan_id/);
    assert.deepEqual(list.params, [5, '%mai%', '%mai%', '%mai%', 2]);
});

test('sửa hồ sơ: quan hệ bị từ chối thì email và họ tên cũng không đổi', async () => {
    const mock = fixture();
    const res = mockRes();
    await member.updateProfile({
        user: { id: 31, role_id: 2 }, body: { email: 'moi@example.org', current_password: PASSWORD, first_name: 'Lan', spouse_id: 99 },
    }, res);
    assert.notEqual(res.statusCode, 200, JSON.stringify(res.body));
    const at = (re) => mock.calls.findIndex((call) => re.test(call.sql));
    for (const write of [/^UPDATE accounts SET email/, /^UPDATE people/]) {
        assert.ok(at(/^BEGIN$/) >= 0 && at(/^BEGIN$/) < at(write), String(write));
    }
    assert.equal(mock.find(/^COMMIT$/).length, 0);
    assert.equal(mock.find(/^ROLLBACK$/).length, 1);
});

test('sửa hồ sơ: email bị người khác giành ngay trước lúc ghi thì trả 400', async () => {
    const base = fixture();
    const db = require('../src/config/db');
    const { query, getConnection } = db;
    db.query = async (sql, params) => {
        if (/^\s*UPDATE accounts SET email/.test(sql)) throw Object.assign(new Error('trùng'), { code: 'ER_DUP_ENTRY' });
        return query(sql, params);
    };
    db.getConnection = async () => ({ ...(await getConnection()), query: db.query });
    const res = mockRes();
    await member.updateProfile({ user, body: { email: 'moi@example.org', current_password: PASSWORD } }, res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /Email đã được/);
    assert.equal(base.find(/^COMMIT$/).length, 0);
});

test('thành viên đã hoàn thiện hồ sơ không tự đăng tiểu sử/ảnh qua /api/me/profile để né duyệt', async () => {
    const direct = fixture(true, 1);
    const res = mockRes();
    await me.updateMyProfile({ user, body: { bio: 'chưa duyệt' } }, res);
    assert.equal(res.statusCode, 403, JSON.stringify(res.body));
    assert.equal(direct.find(/^UPDATE people/).length, 0);

    const other = fixture(true, 1);
    const ok = mockRes();
    await me.updateMyProfile({ user, body: { phone: '123', bio: '' } }, ok);
    assert.equal(ok.statusCode, 200, JSON.stringify(ok.body));
    assert.deepEqual(other.find(/^UPDATE people/)[0].params, ['123', 22], 'ô để trống không xóa tiểu sử đã duyệt');

    const first = fixture(true, 0);
    const completing = mockRes();
    await me.updateMyProfile({ user, body: { full_name: 'Đỗ Mai', gender: '2', bio: 'giới thiệu' } }, completing);
    assert.equal(completing.statusCode, 200, 'lần hoàn thiện đầu tiên vẫn nhập được tiểu sử');
    assert.ok(first.find(/^UPDATE people/)[0].params.includes('giới thiệu'));
});
