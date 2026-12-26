const test = require('node:test');
const assert = require('node:assert/strict');
const {
    toNFC, hasTone, hasVietnameseMarks, normalizeAccented, tokenize, sentenceMode, matchLevel,
} = require('../src/modules/chatbot/text/vietnameseText');

test('thống nhất cách đặt thanh cuối vần, giữ nguyên quý và vần có phụ âm cuối', () => {
    const input = 'HOÀ, khoẻ, Thuỷ, quý, Hoàng';
    const expected = 'HÒA, khỏe, Thủy, quý, Hoàng';
    assert.equal(toNFC(input), expected);
    assert.equal(toNFC(input.normalize('NFD')), expected);
    assert.equal(toNFC(expected), expected);
});

test('phân biệt dấu thanh với mũ, râu và chữ đ ở cả hai dạng Unicode', () => {
    for (const word of ['Đ', 'Ư', 'ơ', 'ô', 'ă', 'â', 'ê']) {
        assert.equal(hasVietnameseMarks(word.normalize('NFD')), true);
        assert.equal(hasTone(word), false);
        assert.equal(sentenceMode(word), 'accented');
    }
    for (const word of ['bà', 'bá', 'bả', 'bã', 'bạ']) {
        assert.equal(hasTone(word.normalize('NFD')), true);
    }
    assert.equal(sentenceMode('ba co'), 'plain');
});

test('chuẩn hóa vẫn giữ dấu và dấu gạch chéo trong ngày tháng', () => {
    assert.equal(normalizeAccented('  GIỖ,  Ông\tNội?!  30/12  '), 'giỗ ông nội 30/12');
    assert.equal(normalizeAccented(null), '');
    assert.deepEqual(tokenize('...'), []);
    assert.equal(matchLevel('?', ''), 0);
});

test('vị trí từ tính trên câu NFC, kể cả sau emoji và tên có dấu tổ hợp', () => {
    const text = '🙏 Đinh Văn Hoà!'.normalize('NFD');
    const tokens = tokenize(text);
    assert.deepEqual(tokens.map((t) => t.text), ['Đinh', 'Văn', 'Hòa']);
    for (const token of tokens) {
        assert.equal(toNFC(text).slice(token.start, token.end), token.text);
        assert.equal(token.capitalised, true);
    }
    assert.equal(tokens[0].hasMark, true);
    assert.equal(tokens[1].noTone, 'văn');
    assert.equal(tokens[1].plain, 'van');
});
