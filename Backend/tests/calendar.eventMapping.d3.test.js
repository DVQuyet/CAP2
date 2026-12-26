const test = require('node:test');
const assert = require('node:assert/strict');
const {
    normalizeReminderDays, normalizeEventType, normalizeVisibility, mapEventRow, toDisplayDate,
} = require('../src/modules/calendar/calendarEvent.mapper');

test('làm tròn hạn nhắc và chặn ngoài khoảng 0 đến 365', () => {
    assert.deepEqual([null, -2, '2.49', '2.5', 366, Infinity, 'abc'].map(normalizeReminderDays),
        [0, 0, 2, 3, 365, 0, 0]);
});

test('chuẩn hóa loại và phạm vi, không tự công khai khi giá trị lạ', () => {
    assert.equal(normalizeEventType(' STUDY '), 'study');
    assert.equal(normalizeEventType('private'), 'personal');
    assert.equal(normalizeVisibility(' Global '), 'global');
    assert.equal(normalizeVisibility('public'), 'personal');
});

test('bản nhắc thiếu người xem không tiết lộ email hoặc quyền sửa', () => {
    const row = mapEventRow({ creator_email: 'a@example.test', repeat_yearly: '0', visibility: null });
    assert.equal(row.creator_name, 'Thành viên');
    assert.deepEqual([row.can_edit, row.can_delete, row.is_global, row.repeat_yearly], [false, false, false, false]);
    assert.equal(row.scope, 'personal');
    assert.equal(row.person_id, null);
    assert.equal(row.event_time, '');
});

test('ID chủ sở hữu dạng chuỗi khớp số, tên hiển thị được ưu tiên hơn email', () => {
    const row = mapEventRow({
        creator_account_id: '12', creator_name: 'Đỗ Hà', creator_email: 'a@example.test', repeat_yearly: '1',
    }, { id: 12, role_id: 3 });
    assert.equal(row.creator_name, 'Đỗ Hà');
    assert.deepEqual([row.can_edit, row.can_delete, row.repeat_yearly], [true, true, true]);
});

test('ngày hiển thị có số 0 đầu, ngày thiếu không sinh chữ undefined', () => {
    assert.equal(toDisplayDate('2026-03-04'), '04/03/2026');
    assert.equal(toDisplayDate(null), '');
});
