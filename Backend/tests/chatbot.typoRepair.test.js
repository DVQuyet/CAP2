const { test } = require('node:test');
const assert = require('node:assert/strict');
const { decodeKeyboard, repairInitial, repairFinal, splitJoined } = require('../src/modules/chatbot/text/repair');
const { normalizeTypingDetailed: normalize } = require('../src/modules/chatbot/typingNormalizer');

test('Telex và VNI chỉ nhận kết quả trong từ điển', () => {
    for (const [input, word] of Object.entries({ oong: 'ông', nooij: 'nội', ba2: 'bà', noi65: 'nội', no6i5: 'nội' })) {
        assert.deepEqual(decodeKeyboard(input), [word]);
    }
    assert.deepEqual(decodeKeyboard('abc65'), []);
    assert.equal(normalize('oong nooij').text, 'ông nội');
});

test('các cặp phụ âm đầu và cuối có đích trong từ điển', () => {
    for (const [input, word] of Object.entries({ lội: 'nội', xinh: 'sinh', chưởng: 'trưởng', dỗ: 'giỗ', rì: 'dì', dợ: 'vợ' })) {
        assert.deepEqual(repairInitial(input), [word]);
    }
    assert.deepEqual(repairFinal('bát'), ['bác']);
    assert.deepEqual(repairFinal('còng'), ['còn']);
});

test('dính chữ cần hai từ, thừa khoảng trắng ghi đúng chỗ sửa', () => {
    assert.deepEqual(splitJoined('ôngnội'), ['ông nội']);
    assert.deepEqual(splitJoined('ôngabc'), []);
    assert.deepEqual(normalize('ông  nội').meta.repairs, [{ from: '  ', to: ' ' }]);
});

test('bảo vệ tên, từ không dấu có cách đọc và ghi lại từng lần sửa', () => {
    for (const text of ['Tìm Nguyễn Văn Bát', 'Tìm Trần Văn Bn', 'Tìm Nguyễn Văn Oong', 'chong toi la ai']) {
        assert.equal(normalize(text).text, text);
    }
    const two = normalize('ba2 noi65 tôi là ai');
    assert.equal(two.meta.repairs.length, 2);
    assert.ok(two.meta.confidence < normalize('bà noi65 tôi là ai').meta.confidence);
    assert.deepEqual(normalize('dc').meta.repairs, [{ from: 'dc', to: 'được' }]);
    assert.deepEqual(normalize('bà tôi là ai z').meta.repairs, [{ from: 'z', to: '' }]);
});
