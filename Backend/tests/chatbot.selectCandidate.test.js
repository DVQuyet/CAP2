// selectCandidate so khớp có dấu (ba mức của text/vietnameseText), không bỏ dấu trước khi so.
const test = require('node:test');
const assert = require('node:assert');
const { selectCandidate } = require('../src/modules/chatbot/conversationFlowService');

const candidates = [
    { id: 11, name: 'Nguyễn Văn Hòa', birthYear: 1950, description: 'Nguyễn Văn Hòa (đời 3, sinh 1950, con của Nguyễn Văn Tâm)' },
    { id: 12, name: 'Nguyễn Văn Hoa', birthYear: 1975, description: 'Nguyễn Văn Hoa (đời 4, sinh 1975, con của Lê Thị Cúc)' },
    { id: 13, name: 'Nguyễn Văn Hóa', birthYear: 2001, description: 'Nguyễn Văn Hóa (đời 5, sinh 2001, con của Trần Thị Lan)' },
];

test('chữ có dấu phân biệt Hòa / Hoa / Hóa', () => {
    assert.strictEqual(selectCandidate('Hóa', candidates), 13);
    assert.strictEqual(selectCandidate('chọn người Hòa', candidates), 11);
    assert.strictEqual(selectCandidate('Hoa', candidates), 12, 'khớp đủ dấu ưu tiên hơn khớp không dấu');
});

test('câu không dấu vẫn chọn được khi chỉ một người khớp; nhiều người khớp như nhau thì không đoán', () => {
    assert.strictEqual(selectCandidate('con ba tran thi lan', candidates), 13);
    assert.strictEqual(selectCandidate('con le thi cuc', candidates), 12);
    assert.strictEqual(selectCandidate('hoa', [candidates[0], candidates[2]]), null);
});

test('giữ số thứ tự, "người thứ hai", năm sinh', () => {
    assert.strictEqual(selectCandidate('2', candidates), 12);
    assert.strictEqual(selectCandidate('số 3', candidates), 13);
    assert.strictEqual(selectCandidate('người thứ hai', candidates), 12);
    assert.strictEqual(selectCandidate('nguoi thu hai', candidates), 12);
    assert.strictEqual(selectCandidate('sinh 1950', candidates), 11);
    assert.strictEqual(selectCandidate('4', candidates), null);
    assert.strictEqual(selectCandidate('Gia phả có bao nhiêu người?', candidates), null);
    assert.strictEqual(selectCandidate('1', []), null);
});
