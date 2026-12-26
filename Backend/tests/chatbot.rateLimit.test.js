// Hỏi quá nhanh: 429 có retryAfterSec (giây) và header Retry-After để giao diện báo "thử lại sau N giây".
const test = require('node:test');
const assert = require('node:assert/strict');

process.env.CHATBOT_RATE_LIMIT_MAX = '2';
process.env.CHATBOT_RATE_LIMIT_WINDOW_MS = '40000';
const { chatbotRateLimit } = require('../src/modules/chatbot/chatbotSecurity');

function ask(user) {
    const seen = { headers: {}, status: 200, body: null, passed: false };
    const res = {
        set(name, value) { seen.headers[name] = value; return res; },
        status(code) { seen.status = code; return res; },
        json(body) { seen.body = body; return res; },
    };
    chatbotRateLimit({ user: { id: user } }, res, () => { seen.passed = true; });
    return seen;
}

test('vượt giới hạn thì 429 kèm số giây còn lại; người khác không bị ảnh hưởng', (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
    assert.equal(ask('a').passed, true);
    assert.equal(ask('a').passed, true);
    t.mock.timers.tick(10_500);
    const blocked = ask('a');
    assert.equal(blocked.passed, false);
    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.code, 'CHATBOT_RATE_LIMITED');
    assert.equal(blocked.body.retryAfterSec, 30);
    assert.equal(blocked.headers['Retry-After'], '30');
    assert.equal(ask('b').passed, true);
    t.mock.timers.tick(30_000);
    assert.equal(ask('a').passed, true);
});
