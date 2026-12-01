const test = require('node:test');
const assert = require('node:assert/strict');
const cacheLib = require('../src/platform/cache');

let counter = 0;
const fresh = (options) => cacheLib.createCache(`test-${(counter += 1)}`, options);

function withClock(t, start = 1000000) {
    const realNow = Date.now;
    let current = start;
    Date.now = () => current;
    t.after(() => { Date.now = realNow; });
    return { advance: (ms) => { current += ms; } };
}

test('get/set/has/delete cơ bản, miss trả undefined', () => {
    const cache = fresh();
    assert.equal(cache.get('a'), undefined);
    cache.set('a', false);
    assert.equal(cache.get('a'), false);
    assert.equal(cache.has('a'), true);
    assert.equal(cache.delete('a'), true);
    assert.equal(cache.has('a'), false);
});

test('TTL của vùng: hết hạn thì mất và được tính vào thống kê', (t) => {
    const clock = withClock(t);
    const cache = fresh({ ttlMs: 100 });
    cache.set('k', 1);
    clock.advance(99);
    assert.equal(cache.get('k'), 1);
    clock.advance(1);
    assert.equal(cache.get('k'), undefined);
    assert.equal(cache.stats().expirations, 1);
});

test('TTL theo từng mục ghi đè TTL vùng; không TTL thì không hết hạn', (t) => {
    const clock = withClock(t);
    const cache = fresh({ ttlMs: 100 });
    cache.set('short', 1, { ttlMs: 10 });
    cache.set('long', 2);
    const forever = fresh();
    forever.set('x', 3);
    clock.advance(50);
    assert.equal(cache.get('short'), undefined);
    assert.equal(cache.get('long'), 2);
    clock.advance(10 ** 9);
    assert.equal(forever.get('x'), 3);
});

test('đầy thì bỏ mục cũ nhất; ghi đè khóa có sẵn không đẩy ai ra', () => {
    const cache = fresh({ max: 3 });
    cache.set('a', 1); cache.set('b', 2); cache.set('c', 3);
    cache.set('a', 10);
    assert.deepEqual(cache.keys(), ['a', 'b', 'c']);
    cache.set('d', 4);
    assert.deepEqual(cache.keys(), ['b', 'c', 'd']);
    assert.equal(cache.stats().evictions, 1);
});

test('đầy thì mục hết hạn được dọn trước, không đẩy mục còn sống', (t) => {
    const clock = withClock(t);
    const cache = fresh({ max: 2 });
    cache.set('old', 1, { ttlMs: 5 });
    cache.set('live', 2);
    clock.advance(10);
    cache.set('new', 3);
    assert.deepEqual(cache.keys(), ['live', 'new']);
    assert.equal(cache.stats().evictions, 0);
});

test('deleteWhere xóa theo điều kiện khóa', () => {
    const cache = fresh();
    cache.set('1:all', 'a'); cache.set('1:public', 'b'); cache.set('2:all', 'c');
    assert.equal(cache.deleteWhere((key) => key.startsWith('1:')), 2);
    assert.deepEqual(cache.keys(), ['2:all']);
});

test('clear theo vùng không đụng vùng khác; clearNamespace theo tên', () => {
    const one = fresh();
    const two = fresh();
    one.set('k', 1); two.set('k', 2);
    assert.equal(cacheLib.clearNamespace(one.namespace), true);
    assert.equal(one.size, 0);
    assert.equal(two.get('k'), 2);
    assert.equal(cacheLib.clearNamespace('khong-co-vung-nay'), false);
});

test('thống kê hits/misses và allStats liệt kê vùng', () => {
    const cache = fresh({ max: 5, ttlMs: 1000 });
    cache.set('a', 1);
    cache.get('a'); cache.get('b');
    const stats = cache.stats();
    assert.deepEqual([stats.hits, stats.misses, stats.size, stats.max, stats.ttlMs], [1, 1, 1, 5, 1000]);
    assert.ok(cacheLib.allStats().some((item) => item.namespace === cache.namespace));
    cache.resetStats();
    assert.equal(cache.stats().hits, 0);
});

test('tên vùng rỗng bị từ chối, tạo lại cùng tên thay vùng cũ; getCache/dropNamespace', () => {
    const cache = fresh();
    assert.throws(() => cacheLib.createCache(''), /không được rỗng/);
    cache.set('k', 1);
    const reloaded = cacheLib.createCache(cache.namespace);
    assert.equal(reloaded.get('k'), undefined);
    assert.equal(cacheLib.getCache(cache.namespace), reloaded);
    assert.equal(cacheLib.dropNamespace(cache.namespace), true);
    assert.equal(cacheLib.getCache(cache.namespace), null);
});

test('ttlMs = 0 nghĩa là hết hạn ngay (tắt cache), không đặt TTL nghĩa là giữ mãi', () => {
    const off = fresh({ ttlMs: 0 });
    off.set('a', 1);
    assert.equal(off.get('a'), undefined);
    const keep = fresh({ ttlMs: undefined });
    keep.set('a', 1);
    assert.equal(keep.get('a'), 1);
});
