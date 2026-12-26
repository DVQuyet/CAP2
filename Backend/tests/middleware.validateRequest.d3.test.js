const test = require('node:test');
const assert = require('node:assert/strict');
const { validate, v } = require('../src/shared/validation/validate');
const { mockRes } = require('./helpers.mockDb');

const check = validate({
    strict: true,
    body: {
        members: v.array(v.object({ id: v.id({ required: true }), name: v.string({ max: 8 }) }), { max: 2 }),
        note: v.string(), enabled: v.boolean(),
    },
    params: { event: v.id({ required: true }) },
    query: { limit: v.int({ min: 1, max: 50 }) },
});

test('query chỉ đọc giữ nguyên, dữ liệu sạch đặt ở validatedQuery', t => {
    const query = Object.freeze({ limit: ' 50 ', q: 'Hà Nội' });
    const req = { get query() { return query; }, params: { event: '9' } };
    const next = t.mock.fn();
    check(req, mockRes(), next);
    assert.equal(next.mock.callCount(), 1);
    assert.equal(req.params.event, 9);
    assert.equal(req.query.limit, ' 50 ');
    assert.deepEqual(req.validatedQuery, { limit: 50, q: 'Hà Nội' });
});

test('lỗi ở params không ghi một phần body hay query đã hợp lệ', () => {
    const req = { body: { enabled: '0', extra: 7 }, params: { event: '4x' }, query: { limit: '10' } };
    const res = check(req, mockRes(), assert.fail);
    assert.equal(res.statusCode, 400);
    assert.deepEqual(req.body, { enabled: '0', extra: 7 });
    assert.equal(req.validatedQuery, undefined);
});

test('gộp lỗi theo thứ tự body, query, params và chỉ đúng mục sai trong mảng', () => {
    const req = { body: { members: [{ id: 1 }, { id: null }] }, query: { limit: 51 }, params: {} };
    const res = check(req, mockRes(), assert.fail);
    assert.deepEqual(res.body.errors.map(e => e.field), ['members', 'limit', 'event']);
    assert.match(res.body.message, /mục 2/);
    assert.equal(res.body.message, res.body.errors[0].message);
});

test('strict bỏ trường ngoài cùng, giữ trường lồng và phân biệt null với không gửi', () => {
    const req = {
        params: { event: 1 }, query: {},
        body: { extra: true, note: null, members: [{ id: '12', name: '  Đỗ Hà ', tag: 0 }] },
    };
    check(req, mockRes(), () => {});
    assert.deepEqual(req.body, { note: null, members: [{ id: 12, name: 'Đỗ Hà', tag: 0 }] });
});
