const { createHash } = require('node:crypto');
const MAX_BYTES = 32 * 1024;

const digest = json => createHash('sha256').update(json).digest('hex');

// Thay dòng cũ bằng dấu nhận diện nhỏ trong cùng lần upsert, giữ TTL và phạm vi hội thoại.
function encodePending(payload) {
    const json = JSON.stringify(payload ?? null);
    if (Buffer.byteLength(json) <= MAX_BYTES) return { json, saved: true };
    return { json: JSON.stringify({ memoryDigest: digest(json) }), saved: false };
}

function readPending(value) {
    let payload = value;
    if (typeof value === 'string') {
        try { payload = JSON.parse(value); } catch { payload = null; }
    }
    if (payload?.memoryDigest) return { available: false, memoryDigest: payload.memoryDigest };
    return { payload: payload ?? null };
}

function matchesPending(payload, memoryDigest) {
    return !memoryDigest || (payload && digest(JSON.stringify(payload)) === memoryDigest);
}

module.exports = { encodePending, readPending, matchesPending };
