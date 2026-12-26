const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createRateLimit } = require('../src/middleware/rateLimitCore');
const { dropNamespace } = require('../src/platform/cache');
const { mockRes } = require('./helpers.mockDb');

function setup(t, options = {}) {
    t.mock.timers.enable({ apis: ['Date'], now: 1000 });
    const limit = createRateLimit({
        name: 'd3', keyGenerator: req => req.key, windowMs: 61001, max: 1, count: 'failures', ...options,
    });
    t.after(() => dropNamespace('rateLimit.d3'));
    return key => {
        const events = new EventEmitter();
        const res = Object.assign(mockRes(), { once: events.once.bind(events) });
        res.set = (name, value) => { res.headers[name] = value; };
        limit({ key }, res, () => { res.allowed = true; });
        res.finish = code => {
            res.statusCode = code;
            events.emit('finish');
        };
        return res;
    };
}

test('đặt chỗ khi chưa trả lời, làm tròn Retry-After và thông báo theo phút', t => {
    const send = setup(t, { message: 'Chờ {minutes} phút' });
    const first = send('a');
    const rejected = send('a');
    assert.equal(rejected.statusCode, 429);
    assert.equal(rejected.headers['Retry-After'], '62');
    assert.equal(rejected.body.message, 'Chờ 2 phút');
    t.mock.timers.tick(61000);
    assert.equal(send('a').body.retryAfterSec, 1);
    first.finish(403);
    t.mock.timers.tick(1);
    assert.equal(send('a').allowed, true);
});

test('khóa trống được bỏ qua nhưng giá trị số 0 vẫn là khóa', t => {
    const send = setup(t);
    for (const key of [null, undefined, '']) {
        send(key).finish(400);
        assert.equal(send(key).allowed, true);
    }
    send(0).finish(400);
    assert.equal(send('0').statusCode, 429);
});

test('phản hồi chuyển hướng và lỗi máy chủ trả lại chỗ, 499 giữ chỗ', t => {
    const send = setup(t);
    send('a').finish(302);
    send('a').finish(500);
    const last = send('a');
    assert.equal(last.allowed, true);
    last.finish(499);
    assert.equal(send('a').statusCode, 429);
    assert.equal(send('b').allowed, true);
});

test('phản hồi cũ không được trả chỗ của cửa sổ mới',
    { todo: 'finish của lượt cũ đang trừ bộ đếm vừa tạo' }, t => {
        const send = setup(t);
        const pending = send('a');
        t.mock.timers.tick(61001);
        send('a').finish(401);
        pending.finish(500);
        assert.equal(send('a').statusCode, 429);
    });

test('thành công ở cửa sổ trước không xóa lỗi mới',
    { todo: 'resetOnSuccess đang xóa cả bộ đếm của cửa sổ sau' }, t => {
        const send = setup(t, { resetOnSuccess: true });
        const pending = send('a');
        t.mock.timers.tick(61001);
        send('a').finish(403);
        pending.finish(204);
        assert.equal(send('a').statusCode, 429);
    });
