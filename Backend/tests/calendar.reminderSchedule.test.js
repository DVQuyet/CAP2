const test = require('node:test');
const assert = require('node:assert/strict');
const { canSendRemindersNow, reminderStartHour, vietnamHour } = require('../src/modules/calendar/reminderSchedule');

const at = (iso) => new Date(iso);

test('giờ Việt Nam không phụ thuộc múi giờ máy chủ', () => {
    assert.equal(vietnamHour(at('2026-12-26T17:00:00Z')), 0);
    assert.equal(vietnamHour(at('2026-12-26T23:30:00Z')), 6);
    assert.equal(vietnamHour(at('2026-12-27T00:00:00Z')), 7);
    assert.equal(vietnamHour(at('2026-12-27T16:59:59Z')), 23);
});

test('tác vụ nền không gửi nhắc lịch trước 7h sáng giờ Việt Nam', () => {
    assert.equal(canSendRemindersNow(at('2026-12-26T17:05:00Z'), {}), false); // 00:05 giờ VN
    assert.equal(canSendRemindersNow(at('2026-12-26T23:59:00Z'), {}), false); // 06:59
    assert.equal(canSendRemindersNow(at('2026-12-27T00:00:00Z'), {}), true); // 07:00
    assert.equal(canSendRemindersNow(at('2026-12-27T16:55:00Z'), {}), true); // 23:55
});

test('REMINDER_START_HOUR đổi được giờ bắt đầu; giá trị sai thì dùng 7h', () => {
    assert.equal(reminderStartHour({ REMINDER_START_HOUR: '0' }), 0);
    assert.equal(canSendRemindersNow(at('2026-12-26T17:05:00Z'), { REMINDER_START_HOUR: '0' }), true);
    assert.equal(reminderStartHour({ REMINDER_START_HOUR: '9' }), 9);
    for (const bad of ['', '  ', 'abc', '24', '-1', '7.5']) assert.equal(reminderStartHour({ REMINDER_START_HOUR: bad }), 7);
    assert.equal(reminderStartHour({}), 7);
});
