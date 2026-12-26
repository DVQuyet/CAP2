// Khu admin: trường không gửi thì giữ nguyên; bản ghi không tồn tại trả 404; cây đang mở được báo tải lại.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const admin = require('../src/modules/admin/admin.controller');

const person = {
    id: 5, clan_id: 3, display_name: 'Đinh Văn An', surname: 'Đinh', middle_name: 'Văn', first_name: 'An',
    gender: 1, birth_date: '1950-02-03', hometown: 'Đà Nẵng', generation: 4,
};
const event = { id: 4, clan_id: 3, title: 'Giỗ tổ', event_date: '2027-01-02', description: 'Mang hoa' };
const tables = { people: [person], events: [event], accounts: [{ id: 9, person_id: 5, role_id: 2, email: 'x@example.test' }], clans: [{ id: 3 }, { id: 4 }] };

function database() {
    const saved = {};
    const fake = createMockDb((sql, params) => {
        if (/FROM subscriptions/.test(sql)) return [[{ status: 'free', person_limit: 20, account_limit: 10 }]];
        const read = /^SELECT .* FROM (people|events|accounts|clans) WHERE id = \?/.exec(sql);
        if (read) return [tables[read[1]].filter((row) => row.id === Number(params[0]))];
        const write = /^UPDATE (people|events) SET (.+) WHERE id = \?/.exec(sql);
        if (write) {
            saved[write[1]] = { ...tables[write[1]][0] };
            write[2].split(',').forEach((part, index) => { saved[write[1]][part.trim().split(' ')[0]] = params[index]; });
        }
        return [[]];
    });
    return { fake, saved };
}
const call = async (handler, id, body) => {
    const emitted = [];
    const res = mockRes();
    const io = { to: (room) => ({ emit: (name) => emitted.push([room, name]) }) };
    await handler({ params: { id }, body, user: { id: 1, role_id: 1 }, app: { locals: { io } } }, res);
    return { ...res, emitted };
};

test('sửa thành viên: chỉ đổi trường được gửi, báo cây của dòng họ', async () => {
    const { saved } = database();
    const res = await call(admin.updateMember, '5', { hometown: 'Huế' });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.deepEqual(saved.people, { ...person, hometown: 'Huế' });
    assert.deepEqual(res.emitted, [['clan_3', 'tree_updated']]);
});

test('sửa thành viên: đổi họ tên mà không gửi tên hiển thị thì ghép lại; xóa trắng tên bị 400', async () => {
    const { saved } = database();
    assert.equal((await call(admin.updateMember, '5', { first_name: 'Bình' })).statusCode, 200);
    assert.equal(saved.people.display_name, 'Đinh Văn Bình');
    const empty = await call(admin.updateMember, '5', { display_name: '', surname: '', middle_name: '', first_name: '' });
    assert.equal(empty.statusCode, 400, JSON.stringify(empty.body));
});

test('sửa thành viên: chuyển sang dòng họ khác thì cả hai cây được báo; dòng họ không tồn tại bị 400', async () => {
    database();
    const moved = await call(admin.updateMember, '5', { clan_id: 4 });
    assert.deepEqual(moved.emitted.map(([room]) => room).sort(), ['clan_3', 'clan_4']);
    assert.equal((await call(admin.updateMember, '5', { clan_id: 99 })).statusCode, 400);
});

test('xóa thành viên: báo cây của dòng họ', async () => {
    createMockDb((sql) => (/FROM people/.test(sql) ? [[person]] : [[]]));
    assert.deepEqual((await call(admin.deleteMember, '5', {})).emitted, [['clan_3', 'tree_updated']]);
});

test('sửa tài khoản chỉ gửi một phần: giữ họ tên và dòng họ đang có', async () => {
    const { fake, saved } = database();
    const renamed = await call(admin.updateAccountAccess, '9', { first_name: 'Bình' });
    assert.equal(renamed.statusCode, 200, JSON.stringify(renamed.body));
    assert.deepEqual(saved.people, { ...person, first_name: 'Bình', display_name: 'Đinh Văn Bình' });

    fake.calls.length = 0;
    assert.equal((await call(admin.updateAccountAccess, '9', { role_id: 2 })).statusCode, 200);
    assert.equal(fake.find(/^DELETE FROM account_clans/).length, 0, 'quản lý không bị gỡ khỏi dòng họ');
    assert.deepEqual(fake.find(/^INSERT INTO account_clans/)[0].params, [9, 3, 5, 9]);
});

test('admin đổi ngày sự kiện: dời cả ngày bắt đầu và kết thúc mà các trang khác đang đọc', async () => {
    const { fake } = database();
    assert.equal((await call(admin.updateEvent, '4', { event_date: '2027-03-05', title: 'Giỗ cụ' })).statusCode, 200);
    const [{ sql, params }] = fake.find(/^UPDATE events/);
    assert.match(sql, /SET end_date = DATE_ADD\(\?, INTERVAL DATEDIFF\(end_date, COALESCE\(start_date, event_date\)\) DAY\), start_date = \?, event_date = \?, title = \? WHERE/);
    assert.deepEqual(params, ['2027-03-05', '2027-03-05', '2027-03-05', 'Giỗ cụ', 4]);
});

test('sửa/xóa sự kiện, ảnh không tồn tại trả 404', async () => {
    const { fake, saved } = database();
    assert.equal((await call(admin.updateEvent, '77', { title: 'X' })).statusCode, 404);
    assert.equal((await call(admin.updateEvent, '4', { title: 'Giỗ cụ' })).statusCode, 200);
    assert.deepEqual(saved.events, { ...event, title: 'Giỗ cụ' });
    createMockDb(() => [{ affectedRows: 0 }]);
    assert.equal((await call(admin.deleteEvent, '77', {})).statusCode, 404);
    assert.equal((await call(admin.deleteGalleryItem, '77', {})).statusCode, 404);
    assert.ok(fake.calls.length);
});

test('tạo sự kiện cho dòng họ không tồn tại bị 400', async () => {
    const { fake } = database();
    const res = await call(admin.createEvent, '', { clan_id: 99, title: 'Giỗ' });
    assert.equal(res.statusCode, 400, JSON.stringify(res.body));
    assert.equal(fake.find(/^INSERT/).length, 0);
});
