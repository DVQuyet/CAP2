// Hỏi quá nhanh: 429 có retryAfterSec (giây) và header Retry-After để giao diện báo "thử lại sau N giây".
const test = require('node:test');
const assert = require('node:assert/strict');

process.env.CHATBOT_RATE_LIMIT_MAX = '2';
process.env.CHATBOT_RELATIONSHIP_RATE_LIMIT_MAX = '4';
process.env.CHATBOT_RATE_LIMIT_WINDOW_MS = '40000';
const { chatbotRateLimit, relationshipRateLimit } = require('../src/modules/chatbot/chatbotSecurity');

function ask(user, limiter = chatbotRateLimit) {
    const seen = { headers: {}, status: 200, body: null, passed: false };
    const res = {
        set(name, value) { seen.headers[name] = value; return res; },
        status(code) { seen.status = code; return res; },
        json(body) { seen.body = body; return res; },
    };
    limiter({ user: { id: user } }, res, () => { seen.passed = true; });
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

test('xem quan hệ trên cây có bộ đếm riêng: không ăn vào lượt chat, vẫn có 429 kèm retryAfterSec', (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: 9_000_000 });
    const look = () => ask('c', relationshipRateLimit);
    for (let index = 0; index < 4; index += 1) assert.equal(look().passed, true);
    const blocked = look();
    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.code, 'CHATBOT_RATE_LIMITED');
    assert.equal(blocked.body.retryAfterSec, 40);
    assert.equal(ask('c').passed, true, 'khung chat của chính người đó vẫn hỏi được');
    assert.equal(ask('c').passed, true);
    assert.equal(ask('c').passed, false, 'hạn mức chat không đổi');
});

test('route: /relationship/:id chỉ qua hạn mức riêng, các route còn lại qua hạn mức chat', () => {
    const stack = require('../src/modules/chatbot/chatbotRoutes').stack;
    const at = (test) => stack.findIndex(test);
    const chatLimit = at((layer) => layer.handle === chatbotRateLimit);
    const relationship = at((layer) => layer.route?.path === '/relationship/:id');
    assert.ok(relationship > 0 && relationship < chatLimit);
    assert.equal(stack[relationship].route.stack[0].handle, relationshipRateLimit);
    const early = stack.slice(0, chatLimit).filter((layer) => layer.route).map((layer) => layer.route.path);
    assert.deepEqual(early, ['/relationship/:id']);
});
