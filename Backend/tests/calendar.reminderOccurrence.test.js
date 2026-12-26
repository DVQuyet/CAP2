const test = require('node:test');
const assert = require('node:assert/strict');
const { addDays, nextOccurrence, dueWindowStart } = require('../src/modules/calendar/reminderOccurrence');

test('sang năm vẫn xét hôm qua, bỏ qua khi ngày đó đã trước hôm qua', () => {
    const event = { event_date: '2024-12-31' };
    assert.equal(nextOccurrence(event, '2026-01-01'), '2025-12-31');
    assert.equal(nextOccurrence(event, '2026-01-02'), '2026-12-31');
});

test('ưu tiên ngày tự tính sớm nhất còn được nhắc bất kể thứ tự, giữ nguyên mảng gốc', () => {
    const event = { event_date: '2024-12-28' };
    const auto = Object.freeze(['2027-12-16', '2025-12-25', '2026-12-25']);
    assert.equal(nextOccurrence(event, '2026-12-26', auto), '2026-12-25');
    assert.equal(nextOccurrence(event, '2026-12-27', auto), '2027-12-16');
});

test('ngưỡng 352 ngày tính cả ngày đầu, lần gửi ngay trước ngưỡng không chặn năm mới', () => {
    const occurrence = '2027-12-28';
    const start = addDays(occurrence, -352);
    const before = addDays(start, -1);
    const options = { occurrence, reminderDays: 365, today: start };
    assert.equal(dueWindowStart({ ...options, today: before }), null);
    assert.equal(dueWindowStart({ ...options, sentOn: before }), start);
    assert.equal(dueWindowStart({ ...options, sentOn: start }), null);
});

test('không nhắc trước thì chỉ bắt đầu từ đúng ngày sự kiện', () => {
    const options = { occurrence: '2026-12-28', reminderDays: 0 };
    assert.equal(dueWindowStart({ ...options, today: '2026-12-27' }), null);
    assert.equal(dueWindowStart({ ...options, today: '2026-12-28' }), options.occurrence);
});
