const test = require('node:test');
const assert = require('node:assert/strict');
const { edgesFor } = require('../src/modules/chatbot/text/lexicon/kinshipEdges');
const { stripAll } = require('../src/modules/chatbot/text/vietnameseText');

// Nguồn xưng hô và đường quan hệ: KEY_EDGES, FORM_EDGES trong chatbot/text/lexicon/kinshipEdges.js.
test('dạng gọi cụ thể ưu tiên hơn đường chung, cả khi gõ không dấu', () => {
    assert.deepEqual(edgesFor('bác'), ['parent', 'older_sibling']);
    assert.deepEqual(edgesFor('bác', 'bác gái'), ['parent', 'older_sister']);
    assert.deepEqual(edgesFor('bác', stripAll('bác trai')), ['parent', 'older_brother']);
});

test('phân biệt phía nội, ngoại khi đi qua con đến cháu', () => {
    assert.deepEqual(edgesFor('cháu nội'), ['son', 'child']);
    assert.deepEqual(edgesFor('cháu ngoại'), ['daughter', 'child']);
    assert.deepEqual(edgesFor('cháu'), ['child', 'child']);
});

test('giữ đúng thứ tự các bước qua hôn nhân', () => {
    assert.deepEqual(edgesFor('mẹ vợ'), ['spouse', 'mother']);
    assert.deepEqual(edgesFor('con dâu'), ['son', 'spouse']);
    assert.deepEqual(edgesFor('mợ'), ['mother', 'brother', 'spouse']);
});

test('khóa không có trong từ điển không tự sinh đường', () => {
    assert.equal(edgesFor(''), null);
    assert.equal(edgesFor('không có mục này'), null);
});
