// Hai quản lý cùng duyệt/từ chối một mục: chỉ một người thành công và chỉ một thông báo được gửi, người kia nhận 409.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const moderation = require('../src/modules/manager/moderation.controller');

const TARGET = {
    id: 8, account_id: 8, person_id: 11, clan_id: 7, role_id: 3, email: 'an@example.org',
    author_account_id: 8, status: 'pending',
};

// DB giả giữ trạng thái của mục: UPDATE có điều kiện 'pending' chỉ trúng khi mục còn chờ duyệt.
function fixture(initial = 'pending', { failNotification = false } = {}) {
    const state = { status: initial };
    const mock = createMockDb((sql) => {
        if (/^UPDATE (accounts|posts|people|family_memories)/.test(sql)) {
            if (/WHERE .*status = 'pending'/.test(sql) && state.status !== 'pending') return [{ affectedRows: 0 }];
            state.status = 'done';
            return [{ affectedRows: 1 }];
        }
        if (/^INSERT INTO notifications/.test(sql)) {
            if (failNotification) throw new Error('lỗi ghi thông báo');
            return [{ insertId: 1 }];
        }
        if (/^SHOW COLUMNS/.test(sql)) return [[{ Field: 'visibility' }, { Field: 'scheduled_publish_at' }, { Field: 'receiver_account_id' }]];
        if (/^SELECT p.clan_id FROM accounts/.test(sql)) return [[{ clan_id: 7 }]];
        if (/FROM clans WHERE/.test(sql)) return [[{ id: 7 }]];
        if (/FROM subscriptions/.test(sql)) return [[{ status: 'free', account_limit: 10 }]];
        if (/^SELECT DISTINCT a.id AS account_id/.test(sql)) return [[]]; // quản lý nhận tin "chờ duyệt đã đổi"
        if (/^SELECT .*FROM (accounts|posts|people|family_memories)/.test(sql)) return [[{ ...TARGET }]];
        return [[]];
    });
    return mock;
}

async function run(handler, sent, id = 4, payloads = []) {
    const res = mockRes();
    await handler({
        user: { id, role_id: 2 },
        params: { id: '8' },
        body: { reason: 'Chưa phù hợp' },
        app: { locals: { emitToAccount: (accountId, name, payload) => { sent.push(name); payloads.push({ accountId, ...payload }); }, emitToClan() {} } },
    }, res);
    return res;
}

const PAIRS = [
    ['tài khoản', moderation.approveUser, moderation.rejectUser],
    ['bài viết', moderation.approvePost, moderation.rejectPost],
    ['hồ sơ', moderation.approveProfileUpdate, moderation.rejectProfileUpdate],
    ['kỷ niệm', moderation.approveMemory, moderation.rejectMemory],
];

for (const [label, approve, reject] of PAIRS) {
    for (const [name, first, second] of [['duyệt + duyệt', approve, approve], ['duyệt + từ chối', approve, reject], ['từ chối + từ chối', reject, reject]]) {
        test(`${label}: ${name} cùng lúc chỉ một người thành công, một thông báo`, async () => {
            const mock = fixture();
            const sent = [];
            const results = await Promise.all([run(first, sent, 4), run(second, sent, 5)]);
            assert.deepEqual(results.map((r) => r.statusCode).sort(), [200, 409]);
            const loser = results.find((r) => r.statusCode === 409);
            assert.equal(loser.body.success, false);
            assert.match(loser.body.message, /không còn chờ duyệt/);
            assert.deepEqual(sent, ['new_notification']);
            assert.equal(mock.find(/^INSERT INTO notifications/).length, 1);
        });
    }
    test(`${label}: mục đã xử lý xong thì từ chối trả 409, không gửi thông báo`, async () => {
        fixture('approved');
        const sent = [];
        assert.equal((await run(reject, sent)).statusCode, 409);
        assert.deepEqual(sent, []);
    });
}

const LINKS = { 'tài khoản': '/user/dashboard', 'bài viết': '/user/submissions', 'hồ sơ': '/user/profile', 'kỷ niệm': '/user/time-capsule' };

for (const [label, handler] of PAIRS.flatMap(([name, approve, reject]) => [[name, approve], [name, reject]])) {
    test(`${handler.name}: lưu thông báo cho người gửi sau khi ghi kết quả, phát kèm id đã lưu`, async () => {
        const mock = fixture();
        const payloads = [];
        assert.equal((await run(handler, [], 4, payloads)).statusCode, 200);
        const saved = mock.calls.findIndex((call) => /^INSERT INTO notifications/.test(call.sql));
        const written = mock.calls.findIndex((call) => /^UPDATE (accounts|posts|people|family_memories)/.test(call.sql));
        assert.ok(written >= 0 && written < saved);
        const commit = mock.calls.findIndex((call) => call.sql === 'COMMIT');
        assert.ok(commit < saved, 'không giữ transaction khi gửi thông báo');
        const { params } = mock.calls[saved];
        assert.ok(params.includes(8) && params.includes('approval_result') && params.includes(LINKS[label]), JSON.stringify(params));
        assert.equal(payloads.length, 1);
        assert.deepEqual([payloads[0].accountId, payloads[0].id, payloads[0].is_read, payloads[0].link_url, payloads[0].relatedId], [8, 1, 0, LINKS[label], 8]);
    });

    test(`${handler.name}: đã ghi kết quả mà lỗi lưu thông báo thì vẫn trả 200 và vẫn phát realtime`, async (t) => {
        const log = t.mock.method(console, 'error', () => {});
        fixture('pending', { failNotification: true });
        const sent = [];
        const res = await run(handler, sent);
        assert.equal(res.statusCode, 200);
        assert.equal(res.body.success, true);
        assert.deepEqual(sent, ['new_notification']);
        assert.equal(log.mock.callCount(), 1);
    });
}
