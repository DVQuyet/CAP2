const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { createMockDb } = require('./helpers.mockDb');
const service = require('../src/modules/manager/managerEvent.service');

const read = (...parts) => fs.readFileSync(path.join(__dirname, '..', ...parts), 'utf8');
// Câu đổi cấu trúc hoặc cập nhật cả bảng events mà hàm ensureManagerEventScheduleColumns cũ từng gửi.
const EVENTS_SCHEMA_SQL = /^(ALTER TABLE events\b|CREATE INDEX \w+ ON events\b|SHOW COLUMNS FROM events\b|UPDATE events SET start_date = COALESCE)/i;

test('mã sự kiện của quản lý không còn đổi cấu trúc bảng events lúc chạy', () => {
    for (const name of ['event.service.js', 'managerEvent.service.js', 'task.service.js']) {
        const source = read('src', 'modules', 'manager', name);
        assert.doesNotMatch(source, /ALTER TABLE events/, name);
        assert.doesNotMatch(source, /CREATE INDEX idx_events_clan_range/, name);
        assert.doesNotMatch(source, /ensureManagerEventScheduleColumns/, name);
        assert.doesNotMatch(source, /UPDATE events\s+SET\s+start_date = COALESCE/, name);
    }
});

test('migration lịch vẫn tạo đủ cột, chỉ mục và điền ngày cho sự kiện cũ', () => {
    const sql = read('..', 'database', 'migrations', '2026_12_26_calendar_runtime_schema.sql');
    for (const part of [
        'ALTER TABLE events ADD COLUMN start_date',
        'ALTER TABLE events ADD COLUMN end_date',
        'ALTER TABLE events ADD COLUMN status',
        'CREATE INDEX idx_events_clan_range ON events (clan_id, start_date, end_date)',
        'SET start_date = COALESCE(start_date, event_date)',
    ]) assert.ok(sql.includes(part), part);
});

test('xem, thêm, sửa sự kiện không gửi câu đổi cấu trúc bảng events', async () => {
    const mock = createMockDb((sql) => {
        if (/^INSERT INTO events/.test(sql)) return [{ insertId: 5 }];
        if (/^UPDATE events SET title/.test(sql)) return [{ affectedRows: 1 }];
        return undefined;
    });
    const admin = { id: 1, role_id: 1 };
    const body = { title: 'Giỗ tổ', start_date: '2026-12-30', clan_id: 7 };
    const listed = await service.getManagerEvents(admin, { clan_id: '7' });
    assert.equal(listed.body.success, true);
    await service.createManagerEvent(admin, body, async () => ({ queued: true }));
    await service.updateManagerEvent(admin, { id: '5' }, body, {});
    assert.ok(mock.find(/FROM events/).length >= 1);
    assert.deepEqual(mock.find(EVENTS_SCHEMA_SQL).map((call) => call.sql), []);
});
