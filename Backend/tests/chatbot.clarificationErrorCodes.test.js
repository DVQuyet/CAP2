const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { createClarificationRepository } = require('../src/modules/chatbot/clarificationRepository');

const load = query => createClarificationRepository(() => ({ query })).loadPending({ accountId: 1, conversationId: 2 });

test('lỗi kiểu dữ liệu của Node đi qua repository nguyên vẹn', async t => {
    const warn = t.mock.method(console, 'warn', () => {});
    await assert.rejects(load(() => createHash('sha256').update(undefined)), { code: 'ERR_INVALID_ARG_TYPE' });
    assert.equal(warn.mock.callCount(), 0);
});

test('lỗi SQL và giao thức được ghi cảnh báo bằng mã', async t => {
    const warn = t.mock.method(console, 'warn', () => {});
    for (const code of ['ER_LOCK_DEADLOCK', 'PROTOCOL_CONNECTION_LOST']) {
        const result = await load(() => { throw Object.assign(new Error('chi tiết nội bộ'), { code }); });
        assert.deepEqual(result, { available: false, failed: true });
        assert.equal(warn.mock.calls.at(-1).arguments.at(-1), code);
    }
    assert.equal(warn.mock.callCount(), 2);
});

test('mã ER_ khác được ghi qua logger cảnh báo, không dùng console.log', async t => {
    const log = t.mock.method(console, 'log', () => {});
    t.mock.method(console, 'warn', () => {});
    const result = await load(() => { throw Object.assign(new Error('x'), { code: 'ER_ACCESS_DENIED_ERROR' }); });
    assert.deepEqual(result, { available: false, failed: true });
    assert.equal(log.mock.callCount(), 0);
});

test('mã lạ ngoài nhóm DB và ERR_* khác bị ném lại', async t => {
    t.mock.method(console, 'warn', () => {});
    for (const code of ['ERR_OUT_OF_RANGE', 'EACCES', 'SOMETHING']) {
        await assert.rejects(load(() => { throw Object.assign(new Error('x'), { code }); }), { code });
    }
});
