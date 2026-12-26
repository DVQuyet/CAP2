const test = require('node:test');
const assert = require('node:assert/strict');
const {
    autoEventRange, isSameOccurrence, applyYearlyRecurrence,
} = require('../src/modules/calendar/calendarRecurrence');
const { addDays, daysBetween } = require('../src/shared/utils/isoCalendar');

const range = { from: '2025-02-01', to: '2025-02-28' };
const birthday = { id: 7, type: 'birthday', person_id: 3, event_date: '2024-02-29', repeat_yearly: true };

test('ngưỡng trùng 176 ngày tính cả hai đầu và đối xứng qua năm dương', () => {
    const date = '2026-12-28';
    for (const sign of [-1, 1]) {
        const edge = addDays(date, sign * 176);
        assert.equal(isSameOccurrence(date, edge), true);
        assert.equal(isSameOccurrence(edge, date), true);
        assert.equal(isSameOccurrence(date, addDays(date, sign * 177)), false);
    }
});

test('chỉ mở rộng khoảng xem khi cần đối chiếu giỗ hoặc sinh nhật gắn với người', () => {
    for (const event of [{ ...birthday, person_id: null }, { ...birthday, type: 'family' }]) {
        assert.deepEqual(autoEventRange({ ...range, userEvents: [event] }), range);
    }
    const expanded = autoEventRange({ ...range, userEvents: [birthday] });
    assert.equal(daysBetween(expanded.from, range.from), 176);
    assert.equal(daysBetween(range.to, expanded.to), 176);
});

test('ngày tự tính ngoài mép tháng chặn bản lặp cùng lần, không lọt vào kết quả tháng', () => {
    const auto = { type: 'birthday', person_id: 3, event_date: addDays(range.to, 1) };
    const options = { userEvents: [birthday], autoEvents: [auto] };
    assert.deepEqual(applyYearlyRecurrence({ ...options, ...range }), { userEvents: [], autoEvents: [] });
    const wider = applyYearlyRecurrence({ ...options, ...range, to: auto.event_date });
    assert.deepEqual(wider, { userEvents: [], autoEvents: [auto] });
});

test('khác người hoặc khác loại không loại trùng, bản lặp ngày nhuận không kế thừa quyền sửa và lần gửi', () => {
    const source = Object.freeze({ ...birthday, can_edit: true, can_delete: true, reminder_sent_at: '2024-02-29' });
    const autoEvents = [
        { type: 'birthday', person_id: 2, event_date: range.to },
        { type: 'death_anniversary', person_id: 3, event_date: range.to },
    ];
    const result = applyYearlyRecurrence({ ...range, userEvents: [source], autoEvents });
    assert.deepEqual(result.autoEvents, autoEvents);
    assert.equal(result.userEvents.length, 1);
    const [copy] = result.userEvents;
    assert.equal(copy.event_date, range.to);
    assert.equal(copy.source_event_id, source.id);
    assert.deepEqual([copy.can_edit, copy.can_delete, copy.reminder_sent_at], [false, false, null]);
});
