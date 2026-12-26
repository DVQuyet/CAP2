const test = require('node:test');
const assert = require('node:assert/strict');
const { questionMode, parseRelationshipTerms } = require('../src/modules/chatbot/text/relationshipParser');

test('dấu chỉ có ở tên riêng không bật chế độ có dấu cho cả câu hỏi', () => {
    assert.equal(questionMode('bo cua Đinh Viết Lâm'.normalize('NFD')), 'plain');
    assert.equal(questionMode('bố cua Đinh Viết Lâm'), 'accented');
    assert.equal(questionMode('Bà toi la ai'), 'accented');
    assert.equal(questionMode(''), 'plain');
});

test('ba và bà tách biệt trong câu có dấu, không đoán một cách đọc khi thiếu dấu', () => {
    assert.deepEqual(parseRelationshipTerms('mẹ của ba').terms[1].keys, ['cha']);
    assert.deepEqual(parseRelationshipTerms('mẹ của bà').terms[1].keys, ['bà']);
    const plain = parseRelationshipTerms('me cua ba');
    assert.equal(plain.ok, true);
    assert.ok(plain.terms[1].keys.includes('cha'));
    assert.ok(plain.terms[1].keys.includes('bà'));
});

test('chọn cụm dài trước, phân biệt từ đứng liền nhau với hai vế nối bằng của', () => {
    const linked = parseRelationshipTerms('mẹ của ông nội');
    assert.deepEqual(linked.terms.map(({ text, joined }) => [text, joined]), [['mẹ', false], ['ông nội', false]]);
    assert.equal(parseRelationshipTerms('ông cô').terms[1].joined, true);
    assert.equal(parseRelationshipTerms('ông của cô').terms[1].joined, false);
});

test('gặp từ ngoài từ điển phải báo điểm dừng, không lấy tiếp phần sau', () => {
    const result = parseRelationshipTerms('mẹ của xyz của bà');
    assert.equal(result.ok, false);
    assert.equal(result.failedAt, 'xyz');
    assert.deepEqual(result.terms.map((term) => term.text), ['mẹ']);
});
