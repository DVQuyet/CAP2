// Ngày ở AI soạn bài / soạn sự kiện không được lùi một hôm ở giờ Việt Nam (UTC+7).
process.env.TZ = 'Asia/Ho_Chi_Minh';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const groqClient = require('../src/modules/chatbot/groqClient');
const ai = require('../src/modules/ai/ai.controller');
const postDraft = require('../src/modules/ai/postDraft.service');

test('dữ kiện sự kiện: cột DATE (mysql2 trả nửa đêm giờ địa phương) giữ đúng ngày', async () => {
    createMockDb(async (sql) => {
        if (/FROM calendar_events WHERE id/.test(sql)) return [[{ title: 'Họp họ', event_date: new Date(2026, 10, 15), visibility: 'global' }]];
        if (/FROM events WHERE id/.test(sql)) return [[{ title: 'Giỗ tổ', start_date: new Date(2026, 10, 15), end_date: new Date(2026, 10, 16) }]];
        return [[]];
    });
    const scope = { clanId: 1, user: { id: 9, role_id: 3 } };
    assert.strictEqual((await postDraft.loadEventFacts('3', scope)).date, '15/11/2026');
    assert.strictEqual((await postDraft.loadEventFacts('manager-event-3-2026-11-15', scope)).date, '15/11/2026 đến 16/11/2026');
});

test('AI soạn sự kiện: trước 7 giờ sáng "hôm nay" vẫn là ngày ở Việt Nam', async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-26T06:30:00+07:00') });
    let sent = null;
    groqClient.callGroq = async (_system, user) => { sent = JSON.parse(user); return JSON.stringify({ event: { title: 'Họp họ' }, manager_tasks: [] }); };
    const res = mockRes();
    await ai.generateEventFormAI({ user: { id: 9 }, body: { prompt: 'họp họ' } }, res);
    assert.strictEqual(sent.today, '2026-12-26');
    assert.strictEqual(res.body.event.event_date, '2026-12-26');
});
