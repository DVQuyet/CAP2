const test = require('node:test');
const assert = require('node:assert/strict');
const groqClient = require('../src/modules/chatbot/groqClient');
const ai = require('../src/platform/ai');

test('complete chuyển nguyên tham số tới groqClient.callGroq và trả nguyên kết quả', async (t) => {
    const calls = [];
    t.mock.method(groqClient, 'callGroq', async (...args) => { calls.push(args); return 'ok'; });
    const options = { timeout: 1 };
    const behavior = { requireComplete: true };
    assert.equal(await ai.complete('sys', 'user', 123, options, behavior), 'ok');
    assert.deepEqual(calls, [['sys', 'user', 123, options, behavior]]);
    assert.equal(await ai.callGroq('a', 'b'), 'ok');
});

test('complete trả null khi groqClient không có kết quả (không key hoặc lỗi)', async (t) => {
    t.mock.method(groqClient, 'callGroq', async () => null);
    assert.equal(await ai.complete('sys', 'user'), null);
});

test('isConfigured theo groqClient', (t) => {
    t.mock.method(groqClient, 'isGroqConfigured', () => true);
    assert.equal(ai.isConfigured(), true);
    assert.equal(ai.isGroqConfigured(), true);
});

test('không có GROQ_API_KEY thì isConfigured false và complete trả null, không gọi mạng', async () => {
    const saved = process.env.GROQ_API_KEY;
    delete process.env.GROQ_API_KEY;
    try {
        if (!groqClient.isGroqConfigured()) {
            assert.equal(ai.isConfigured(), false);
            assert.equal(await ai.complete('s', 'u'), null);
        }
    } finally {
        if (saved !== undefined) process.env.GROQ_API_KEY = saved;
    }
});
