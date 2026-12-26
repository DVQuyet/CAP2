const test = require('node:test');
const assert = require('node:assert/strict');
const {
    isKeepPlainPhrase, isKeepPlainWord, isKeepWord, isKnownWord, knownWithSamePlain,
} = require('../src/modules/chatbot/text/lexicon');

// Nguồn từ và cụm cần giữ nguyên: chatbot/text/lexicon/words.js và chú thích noPlain trong lexicon/index.js.
test('cụm cần giữ có thể nằm bên trái hoặc bên phải từ đang xét', () => {
    assert.equal(isKeepPlainPhrase('thông', 'minh', ''), true);
    assert.equal(isKeepPlainPhrase('', 'minh', 'bạch'), true);
    assert.equal(isKeepPlainPhrase('', 'minh', ''), false);
});

test('giữ chi trong cụm về nhánh, không áp dụng cho mọi từ đứng cạnh chi', () => {
    assert.equal(isKeepPlainPhrase('thuộc', 'chi', ''), true);
    assert.equal(isKeepPlainPhrase('', 'chi', 'trưởng'), true);
    assert.equal(isKeepPlainPhrase('ngày', 'chi', 'năm'), false);
});

test('phân biệt từ không dấu hợp lệ và từ có dấu cần bảo toàn', () => {
    assert.equal(isKeepPlainWord('nam'), true);
    assert.equal(isKeepPlainWord('năm'), false);
    assert.equal(isKnownWord('năm'), true);
    assert.equal(isKeepWord('dương'), true);
    assert.equal(isKeepWord('tối'), true);
});

test('không thêm cách gọi vùng miền bị loại khi khôi phục dấu', () => {
    const candidates = knownWithSamePlain('me');
    assert.ok(candidates.includes('mẹ'));
    assert.ok(!candidates.includes('mệ'));
    assert.deepEqual(knownWithSamePlain('???'), []);
});
