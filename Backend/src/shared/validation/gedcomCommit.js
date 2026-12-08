const { validate, v } = require('./validate');

module.exports = validate({ body: {
    preview_hash: v.string({ required: true, pattern: /^[a-f0-9]{64}$/ }),
    idempotency_key: v.string({ required: true, trim: false, codePoints: true, min: 8, max: 64 }),
    decisions: v.string({ max: 5 * 1024 * 1024 }),
} });
