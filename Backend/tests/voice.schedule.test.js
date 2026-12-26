// Hẹn giờ gửi ghi âm: giờ trên giao diện là giờ Việt Nam, máy chủ và DB chạy UTC. DB giả.
process.env.TZ = 'UTC';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.VOICE_SCHEDULED_JOB_DISABLED = 'true';
process.env.VOICE_STORAGE_ROOT = require('path').join(require('os').tmpdir(), 'cap2-voice-test');

const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const { createMockDb } = require('./helpers.mockDb');
const voiceRoutes = require('../../voice/backend/backendRoutes');

let mock;
let baseUrl;
let server;
let failInsert = false;
test.before(async () => {
    mock = createMockDb((sql) => {
        if (/FROM accounts WHERE id = \?/.test(sql)) return [[{ id: 1, role_id: 1, status: 'active' }]];
        if (/FROM recordings/.test(sql) && /^SELECT/.test(sql)) {
            return [[{ id: 5, account_id: 1, person_id: 101, clan_id: 3, status: 'completed', transcript: 'chào', storage_path: 'recordings/a.webm' }]];
        }
        if (/AS receiver_account_id/.test(sql)) return [[{ receiver_account_id: 12, receiver_person_id: 112, clan_id: 3, is_living: 1 }]];
        if (/INSERT INTO voice_recording_recipients/.test(sql)) {
            if (failInsert) throw new Error("Unknown column 'x' in 'field list'");
            return [{ insertId: 9 }];
        }
        if (/^INSERT/.test(sql)) return [{ insertId: 1 }];
        return [[]];
    });
    const app = express();
    app.use(express.json());
    app.use('/api/voice', voiceRoutes);
    server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
    baseUrl = `http://127.0.0.1:${server.address().port}/api/voice`;
});
test.after(() => new Promise((resolve) => server.close(resolve)));

async function post(path, body) {
    mock.calls.length = 0;
    const response = await fetch(baseUrl + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt.sign({ id: 1 }, process.env.JWT_SECRET)}` },
        body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
}
const send = (scheduled_at) => post('/recordings/5/send', { recipients: [{ account_id: 12 }], scheduled_at });
const vietnamClock = (offsetHours) => new Date(Date.now() + (7 + offsetHours) * 3600000).toISOString().slice(0, 16);

test('giờ hẹn hiểu là giờ Việt Nam: đã qua thì gửi ngay, chưa tới thì chờ', async () => {
    assert.equal((await send(vietnamClock(-1))).body.recipients[0].send_status, 'sent');
    assert.equal((await send(vietnamClock(1))).body.recipients[0].send_status, 'pending');
});

test('giờ hẹn có múi giờ được đổi về giờ Việt Nam trước khi lưu và trả kèm +07:00', async () => {
    const res = await send('2099-01-01T13:00:00.000Z');
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.ok(mock.find(/INSERT INTO voice_recording_recipients/)[0].params.includes('2099-01-01 20:00:00'));
    assert.equal(res.body.recipients[0].scheduled_at, '2099-01-01T20:00:00+07:00');
});

test('giờ hẹn sai trả 400; lỗi DB không lộ ra ngoài', async (t) => {
    t.mock.method(console, 'error', () => {});
    assert.equal((await send('ngày mai')).status, 400);
    failInsert = true;
    t.after(() => { failInsert = false; });
    const res = await send(null);
    assert.equal(res.status, 500);
    assert.doesNotMatch(res.body.message, /column/i);
});

test('quét lịch gửi so với giờ Việt Nam và không lấy email làm tên người gửi', async () => {
    await post('/recording-recipients/process-due', {});
    const [{ sql }] = mock.find(/FROM voice_recording_recipients vrr/);
    assert.match(sql, /scheduled_at <= DATE_ADD\(UTC_TIMESTAMP\(\), INTERVAL 7 HOUR\)/);
    assert.doesNotMatch(sql, /email/i);
});
