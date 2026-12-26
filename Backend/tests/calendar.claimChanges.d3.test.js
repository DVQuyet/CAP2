const test = require('node:test');
const assert = require('node:assert/strict');
const { readClaimedEvent } = require('../src/modules/calendar/readClaimedEvent');
const { createMockDb } = require('./helpers.mockDb');
const db = require('../src/config/db');

function setup(t, handler) {
    t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-20T17:00:00Z') });
    const { query, getConnection } = db;
    t.after(() => Object.assign(db, { query, getConnection }));
    return createMockDb(handler);
}

const event = {
    id: 9, clan_id: 3, event_date: '2025-11-21', repeat_yearly: 1, reminder_days: 2,
    type: 'family', person_id: 112, occurrence: '2026-11-21',
};

function currentRow(t, row) {
    return setup(t, sql => {
        if (sql.startsWith('SELECT')) return [row ? [row] : []];
    });
}

test('đọc lại nội dung và quyền mới, chỉ thay ngày bằng lần lặp đã tính', async (t) => {
    const current = { ...event, occurrence: undefined, title: 'Đã đổi', visibility: 'personal' };
    const mock = currentRow(t, current);
    assert.deepEqual(await readClaimedEvent(event), { ...current, event_date: event.occurrence });
    assert.equal(current.event_date, '2025-11-21');
    assert.equal(mock.find(/^UPDATE/).length, 0);
});

test('đổi họ, ngày, hạn nhắc hoặc quy tắc lặp đều nhả đúng lượt đã giữ', async (t) => {
    let row;
    const mock = setup(t, sql => sql.startsWith('SELECT') ? [[row]] : undefined);
    for (const change of [{ clan_id: 7 }, { event_date: '2025-11-22' }, { reminder_days: 0 }, { repeat_yearly: 0 }]) {
        row = { ...event, ...change };
        assert.equal(await readClaimedEvent(event), null);
    }
    assert.deepEqual(mock.find(/SET reminder_sent_at = NULL/).map(c => c.params), [[9], [9], [9], [9]]);
});

test('đổi người gắn làm mất hiệu lực ngày đã tính, không ảnh hưởng lịch một lần', async (t) => {
    const row = { ...event, person_id: null, occurrence: undefined };
    const mock = currentRow(t, row);
    assert.equal(await readClaimedEvent(event), null);
    assert.deepEqual(await readClaimedEvent({ ...event, occurrence: undefined }), row);
    assert.equal(mock.find(/^UPDATE/).length, 1);
});

test('lịch vừa bị xóa không gửi và không ghi lại dấu nhắc', async (t) => {
    const mock = currentRow(t, null);
    assert.equal(await readClaimedEvent(event), null);
    assert.equal(mock.calls.length, 1);
});

test('lỗi nhả lượt được báo cho bộ xử lý, không trả bản ghi cũ để gửi', async (t) => {
    setup(t, sql => {
        if (sql.startsWith('UPDATE')) throw new Error('release failed');
        return [[{ ...event, type: 'study' }]];
    });
    await assert.rejects(readClaimedEvent(event), /release failed/);
});
