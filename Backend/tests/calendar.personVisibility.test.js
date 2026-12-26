// Sinh nhật/giỗ tự tính trên lịch phải lọc người như cây gia phả: bỏ tài khoản chưa duyệt và người đã lưu trữ.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('assert');
const { createMockDb } = require('./helpers.mockDb');
const calendar = require('../src/modules/calendar/calendar.controller');

const born = (id, name, extra) => ({ id, display_name: name, is_living: 1, birth_date: '1980-05-01', birth_date_precision: 'exact', ...extra });
const PEOPLE = [born(1, 'Đang dùng', { status: 'active' }), born(2, 'Chưa có tài khoản'), born(3, 'Chờ duyệt', { status: 'pending' }), born(4, 'Đã lưu trữ', { archived: true })];

// DB giả chỉ bỏ người khi câu SQL thật sự có điều kiện lọc tương ứng.
const setup = () => createMockDb((sql) => {
    if (!/FROM people WHERE clan_id = \?/.test(sql)) return [[]];
    const dropsArchived = /LEFT JOIN archived_members am/.test(sql) && /am\.id IS NULL/.test(sql);
    const dropsPending = /a\.id IS NULL OR a\.status = 'active'/.test(sql);
    return [PEOPLE.filter((p) => !(dropsArchived && p.archived) && !(dropsPending && p.status && p.status !== 'active'))];
});

test('lịch chỉ hiện sinh nhật của người đang hiện trên cây', async () => {
    const mock = setup();
    const events = await calendar.buildYearlyPersonEvents({ clanId: 1, from: '2026-01-01', to: '2026-12-31' });
    assert.deepStrictEqual(events.map((e) => e.person_id), [1, 2]);
    const query = mock.find(/FROM people WHERE clan_id = \?/)[0];
    assert.strictEqual((query.sql.match(/\?/g) || []).length, query.params.length, 'đủ tham số cho câu SQL');
});

test('lọc thêm theo danh sách người khi được yêu cầu', async () => {
    const mock = setup();
    await calendar.buildYearlyPersonEvents({ clanId: 1, from: '2026-01-01', to: '2026-12-31', personIds: [3, 4] });
    const query = mock.find(/FROM people WHERE clan_id = \?/)[0];
    assert.deepStrictEqual(query.params, [1, 1, 3, 4]);
});
