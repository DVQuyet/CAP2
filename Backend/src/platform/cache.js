// Cache trong bộ nhớ tiến trình, chia theo vùng (namespace). Một máy chủ, một tiến trình: không Redis.
// Mỗi vùng có giới hạn số mục (max) và TTL tùy chọn (ttlMs). Đầy thì bỏ mục cũ nhất theo thứ tự thêm vào
// (ghi đè khóa đã có không đổi thứ tự). Thời gian đọc bằng Date.now() mỗi lần gọi để test giả lập được.
// Mã mới cần nhớ tạm dữ liệu thì tạo vùng ở đây, không khai báo `new Map()` cấp module.

const DEFAULT_MAX = 1000;
const registry = new Map();

function positiveOrNull(value) {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : null;
}

// TTL: không đặt (undefined/null/không phải số) = không hết hạn; 0 = hết hạn ngay (tức là tắt cache).
function ttlOrNull(value) {
    if (value === undefined || value === null || value === '') return null;
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? number : null;
}

function createCache(namespace, options = {}) {
    const name = String(namespace || '').trim();
    if (!name) throw new Error('Tên vùng cache không được rỗng');

    const max = positiveOrNull(options.max) || DEFAULT_MAX;
    const defaultTtlMs = ttlOrNull(options.ttlMs);
    const entries = new Map();
    const counters = { hits: 0, misses: 0, evictions: 0, expirations: 0 };

    const isExpired = (entry, current) => entry.expiresAt !== null && entry.expiresAt <= current;

    function readLive(key) {
        const entry = entries.get(key);
        if (!entry) return undefined;
        if (isExpired(entry, Date.now())) {
            entries.delete(key);
            counters.expirations += 1;
            return undefined;
        }
        return entry;
    }

    function prune() {
        const current = Date.now();
        let removed = 0;
        for (const [key, entry] of [...entries]) {
            if (!isExpired(entry, current)) continue;
            entries.delete(key);
            counters.expirations += 1;
            removed += 1;
        }
        return removed;
    }

    const api = {
        namespace: name,
        get(key) {
            const entry = readLive(key);
            if (!entry) {
                counters.misses += 1;
                return undefined;
            }
            counters.hits += 1;
            return entry.value;
        },
        has(key) {
            return Boolean(readLive(key));
        },
        // setOptions.ttlMs ghi đè TTL mặc định của vùng cho riêng mục này.
        set(key, value, setOptions = {}) {
            const own = ttlOrNull(setOptions.ttlMs);
            const ttlMs = own === null ? defaultTtlMs : own;
            const expiresAt = ttlMs === null ? null : Date.now() + ttlMs;
            if (!entries.has(key) && entries.size >= max) {
                prune();
                while (entries.size >= max) {
                    entries.delete(entries.keys().next().value);
                    counters.evictions += 1;
                }
            }
            entries.set(key, { value, expiresAt });
            return value;
        },
        delete(key) {
            return entries.delete(key);
        },
        // Xóa các mục có khóa thỏa điều kiện (vd cùng tiền tố dòng họ); trả số mục đã xóa.
        deleteWhere(predicate) {
            let removed = 0;
            for (const [key, entry] of [...entries]) {
                if (!predicate(key, entry.value)) continue;
                entries.delete(key);
                removed += 1;
            }
            return removed;
        },
        clear() {
            entries.clear();
        },
        prune,
        keys() {
            prune();
            return [...entries.keys()];
        },
        get size() {
            prune();
            return entries.size;
        },
        stats() {
            return { namespace: name, size: entries.size, max, ttlMs: defaultTtlMs, ...counters };
        },
        resetStats() {
            for (const key of Object.keys(counters)) counters[key] = 0;
        },
    };

    // Nạp lại module (test xóa require.cache) thì vùng cùng tên được thay bằng bản mới, như một Map mới.
    registry.set(name, api);
    return api;
}

function getCache(namespace) {
    return registry.get(namespace) || null;
}

function clearNamespace(namespace) {
    const cache = registry.get(namespace);
    if (!cache) return false;
    cache.clear();
    return true;
}

function clearAll() {
    for (const cache of registry.values()) cache.clear();
}

function allStats() {
    return [...registry.values()].map((cache) => cache.stats());
}

// Chỉ dùng trong test: gỡ vùng khỏi sổ để tạo lại cùng tên.
function dropNamespace(namespace) {
    return registry.delete(namespace);
}

module.exports = { createCache, getCache, clearNamespace, clearAll, allStats, dropNamespace, DEFAULT_MAX };
