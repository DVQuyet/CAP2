const test = require('node:test');
const assert = require('node:assert/strict');
const { createClarificationRepository } = require('../src/modules/chatbot/clarificationRepository');

test('phân biệt lỗi lập trình, thiếu bảng/cột và lỗi kết nối', async t => {
    const warn = t.mock.method(console, 'warn', () => {});
    const run = error => createClarificationRepository(() => ({ query() { throw error; } })).getPreference({ accountId: 1, key: 'kin_order_interp' });
    const bug = new TypeError('lỗi lập trình');
    await assert.rejects(run(bug), error => error === bug);
    for (const code of ['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR']) {
        assert.deepEqual(await run(Object.assign(new Error(), { code })), { available: false });
    }
    assert.equal(warn.mock.callCount(), 0);
    const error = Object.assign(new Error('nội dung riêng tư'), { code: 'ECONNRESET' });
    assert.deepEqual(await run(error), { available: false, failed: true });
    assert.equal(warn.mock.callCount(), 1);
    assert.equal(warn.mock.calls[0].arguments.at(-1), error.code);
    assert.ok(!warn.mock.calls[0].arguments.join(' ').includes(error.message));
});
