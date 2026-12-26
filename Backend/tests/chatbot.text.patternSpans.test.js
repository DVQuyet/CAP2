const test = require('node:test');
const assert = require('node:assert/strict');
const { pattern } = require('../src/modules/chatbot/text/pattern');
const { toNFC } = require('../src/modules/chatbot/text/vietnameseText');

test('mức sai thanh vẫn trả đúng lát cắt gốc sau emoji, tab và dấu tổ hợp', () => {
    const query = '🙏 Bà  của\tĐinh Văn Hoà lả ai?'.normalize('NFD');
    const result = pattern('{kin} của (?<name>.+?) {ask:who}').match(query);
    assert.equal(result.level, 2);
    assert.equal(result.groups.name, 'Đinh Văn Hòa');
    assert.equal(result.groups.ask, 'lả ai');
    assert.equal(toNFC(query).slice(result.start, result.end), 'Bà  của\tĐinh Văn Hòa lả ai');
    for (const [name, span] of Object.entries(result.spans)) {
        assert.equal(toNFC(query).slice(span.start, span.end), result.groups[name]);
    }
});

test('nhóm tùy chọn vắng mặt không để lại giá trị hay vị trí của lần khớp trước', () => {
    const lookup = pattern('^{kin}(?: của {self})? {ask:who}$');
    assert.equal(lookup.match('bà của tôi là ai').groups.self, 'tôi');
    const short = lookup.match('bà là ai');
    assert.deepEqual(short.groups, { kin: 'bà', ask: 'là ai' });
    assert.equal(Object.hasOwn(short.spans, 'self'), false);
});

test('lượng từ số trong mẫu không phải nhóm từ điển, số liền từ không phải ranh giới', () => {
    const date = pattern('^giỗ (?<day>\\d{1,2})/(?<month>\\d{1,2})$');
    assert.deepEqual(date.match('GIỖ 15/8').groups, { day: '15', month: '8' });
    assert.equal(date.match('giỗ 015/8'), null);
    assert.equal(pattern('\\bgiỗ\\b').match('giỗ2'), null);
});
