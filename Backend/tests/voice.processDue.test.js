// Q-4 mục 5: POST /api/voice/recording-recipients/process-due xử lý lịch gửi ghi âm của MỌI dòng họ,
// nên chỉ admin gọi được; member và manager bị 403 và không chạm bảng voice. DB giả.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.VOICE_SCHEDULED_JOB_DISABLED = 'true';
process.env.VOICE_STORAGE_ROOT = require('path').join(require('os').tmpdir(), 'cap2-voice-test');

const test = require('node:test');
const assert = require('assert');
const express = require('express');
const jwt = require('jsonwebtoken');
const { createMockDb } = require('./helpers.mockDb');
const { invalidateAccountCache } = require('../src/middleware/authMiddleware');
const voiceRoutes = require('../../voice/backend/backendRoutes');

const ROLE_BY_ACCOUNT = { 1: 1, 2: 2, 3: 3 }; // admin, manager, member
let server;
let baseUrl;
let mock;

test.before(async () => {
    mock = createMockDb((sql, params) => {
        if (/FROM accounts WHERE id = \?/.test(sql)) {
            const roleId = ROLE_BY_ACCOUNT[params[0]];
            return [roleId ? [{ id: params[0], role_id: roleId, status: 'active' }] : []];
        }
        if (/^SHOW COLUMNS FROM/.test(sql)) return [[]];
        if (/^ALTER TABLE/.test(sql)) return [{ affectedRows: 0 }];
        return [[]];
    });
    invalidateAccountCache();
    const app = express();
    app.use(express.json());
    app.use('/api/voice', voiceRoutes);
    server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => new Promise((resolve) => server.close(resolve)));

const processDue = (accountId) => fetch(`${baseUrl}/api/voice/recording-recipients/process-due`, {
    method: 'POST',
    headers: accountId ? { Authorization: `Bearer ${jwt.sign({ id: accountId }, process.env.JWT_SECRET)}` } : {},
});
const voiceQueries = () => mock.find(/voice_recording_recipients|recordings/);

test('chưa đăng nhập bị 401', async () => {
    assert.strictEqual((await processDue(null)).status, 401);
});

test('member và manager bị 403, không quét lịch gửi', async () => {
    for (const accountId of [3, 2]) {
        const response = await processDue(accountId);
        assert.strictEqual(response.status, 403, `account ${accountId}`);
        assert.strictEqual((await response.json()).success, false);
    }
    assert.deepStrictEqual(voiceQueries().map((c) => c.sql), []);
});

test('admin gọi được và quét lịch gửi đến hạn', async () => {
    const response = await processDue(1);
    assert.strictEqual(response.status, 200);
    assert.deepStrictEqual(await response.json(), { success: true, scanned: 0, sent: 0, failed: 0 });
    assert.ok(mock.find(/FROM voice_recording_recipients vrr/).length > 0);
});
