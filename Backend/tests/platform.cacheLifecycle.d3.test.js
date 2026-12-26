const test = require('node:test');
const assert = require('node:assert/strict');
const { createCache, dropNamespace } = require('../src/platform/cache');

function cacheFor(t) {
    t.mock.timers.enable({ apis: ['Date'], now: 1000 });
    const cache = createCache('d3.lifecycle', { ttlMs: 50, max: 2 });
    t.after(() => dropNamespace(cache.namespace));
    return cache;
}

test('ghi lại ngay trước hạn gia hạn TTL nhưng không đổi thứ tự loại bỏ', t => {
    const cache = cacheFor(t);
    cache.set('a', 1);
    cache.set('b', 2, { ttlMs: 100 });
    t.mock.timers.tick(49);
    cache.set('a', 3);
    t.mock.timers.tick(1);
    assert.equal(cache.get('a'), 3);
    cache.set('c', 4);
    assert.deepEqual(cache.keys(), ['b', 'c']);
    assert.equal(cache.stats().evictions, 1);
});

test('mục hết hạn ngay không chiếm chỗ khi thêm mục kế tiếp', t => {
    const cache = cacheFor(t);
    cache.set('live', false);
    cache.set('off', null, { ttlMs: 0 });
    cache.set('other', 2);
    assert.deepEqual(cache.keys(), ['live', 'other']);
    assert.equal(cache.stats().expirations, 1);
    assert.equal(cache.stats().evictions, 0);
});

test('xóa theo tiền tố và vai trò không xóa nhầm họ có cùng chữ số đầu', t => {
    const cache = cacheFor(t);
    cache.set('3:12', { role: 'member' });
    cache.set('30:12', { role: 'member' });
    const remove = (key, value) => key.startsWith('3:') && value.role === 'member';
    assert.equal(cache.deleteWhere(remove), 1);
    assert.equal(cache.deleteWhere(remove), 0);
    assert.deepEqual(cache.keys(), ['30:12']);
});

test('has và prune không đếm trùng lượt hết hạn hoặc ghi nhận hit/miss', t => {
    const cache = cacheFor(t);
    cache.set('one', 1);
    cache.set('two', 2);
    t.mock.timers.tick(50);
    assert.equal(cache.has('one'), false);
    assert.equal(cache.prune(), 1);
    assert.equal(cache.size, 0);
    const { hits, misses, expirations } = cache.stats();
    assert.deepEqual([hits, misses, expirations], [0, 0, 2]);
});
