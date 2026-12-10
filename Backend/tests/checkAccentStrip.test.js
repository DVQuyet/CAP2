// L14 bước 4: script CI cấm thêm chỗ bỏ dấu trong src/modules/chatbot (scripts/check-accent-strip.js).
const test = require('node:test');
const assert = require('node:assert/strict');

const { measure, compare, isStripLine } = require('../scripts/check-accent-strip');

test('nhận các dấu hiệu bỏ dấu, bỏ qua mã thường', () => {
    assert.equal(isStripLine("value.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '')"), true);
    assert.equal(isStripLine('const key = normalizeText(name);'), true);
    assert.equal(isStripLine('return stripDiacritics(text);'), true);
    assert.equal(isStripLine("text.normalize('NFC')"), false);
    assert.equal(isStripLine('const same = sameAt(a, b, 2);'), false);
});

test('file mới có chỗ bỏ dấu thì lỗi; file cũ chỉ được giảm', () => {
    const files = {
        'src/modules/chatbot/old.js': "a.normalize('NFD')\nb\nnormalizeText(x)\n",
        'src/modules/chatbot/new.js': 'stripDiacritics(y)\n',
        'src/modules/chatbot/clean.js': 'toNFC(z)\n',
    };
    const found = measure(Object.keys(files), (file) => files[file]);
    assert.deepEqual(found, { 'src/modules/chatbot/old.js': 2, 'src/modules/chatbot/new.js': 1 });

    const { errors, lowered } = compare(found, { 'src/modules/chatbot/old.js': 3, 'src/modules/chatbot/gone.js': 1 });
    assert.equal(errors.length, 1);
    assert.match(errors[0], /new\.js/);
    assert.deepEqual(lowered, { 'src/modules/chatbot/old.js': 2, 'src/modules/chatbot/gone.js': 0 });

    assert.match(compare({ 'src/modules/chatbot/old.js': 4 }, { 'src/modules/chatbot/old.js': 3 }).errors[0], /chỉ được giảm/);
});
