// Tác vụ nền nhắc lịch: chỉ khởi động một lần, chờ tới 7h sáng Việt Nam mới quét, quét lại mỗi 5 phút.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
delete process.env.REMINDER_START_HOUR;

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb } = require('./helpers.mockDb');
const { startCalendarReminderScheduler } = require('../src/modules/calendar/calendar.controller');

const flush = async () => { for (let i = 0; i < 20; i += 1) await Promise.resolve(); };

test('khởi động hai lần vẫn một lịch chạy; trước 7h không quét; lỗi một lượt không dừng các lượt sau', async (t) => {
    t.mock.method(console, 'error', () => {});
    t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: Date.parse('2026-12-25T23:54:00Z') });
    let broken = false;
    const mock = createMockDb(() => { if (broken) throw new Error('DB lỗi'); return [[]]; });
    const sweeps = () => mock.find(/WHERE reminder_sent_at IS NULL/).length;
    startCalendarReminderScheduler();
    startCalendarReminderScheduler();

    t.mock.timers.tick(10000); await flush();
    assert.equal(sweeps(), 0, '6h54 sáng Việt Nam');
    t.mock.timers.tick(290000); await flush();
    assert.equal(sweeps(), 0, '6h59');
    broken = true;
    t.mock.timers.tick(300000); await flush();
    assert.equal(sweeps(), 1, '7h04, lượt này gặp lỗi DB');
    broken = false;
    t.mock.timers.tick(300000); await flush();
    assert.equal(sweeps(), 2);
});
