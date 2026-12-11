// "X là con thứ mấy?", "X có phải con trưởng không?": parser intents/childOrder.js và childOrderHandler.describeChildOrder.
const test = require('node:test');
const assert = require('node:assert/strict');
const intentParser = require('../src/modules/chatbot/intentParserService');
const { describeChildOrder } = require('../src/modules/chatbot/childOrderHandler');

test('parser: hỏi thứ bậc và câu có/không', () => {
    const order = intentParser.parse('Cô Hạnh là con thứ mấy?');
    assert.equal(order.intent, 'child_order');
    assert.equal(order.entities.asked, null);
    assert.ok(order.entities.targetName.includes('Hạnh'));
    assert.equal(intentParser.parse('Bố tôi là con trưởng phải không?').entities.asked, 'first');
    assert.equal(intentParser.parse('Đinh Văn Hùng có phải con út không?').entities.asked, 'last');
    assert.deepEqual(intentParser.parse('Tôi là con thứ mấy?').entities.targetName, ['tôi']);
    assert.equal(intentParser.parse('Ai là con trưởng của ông Hòa?').intent, 'list_children', 'câu hỏi con cả của X giữ như cũ');
});

test('câu trả lời: vị trí, con cả/út/một, có/không', () => {
    const siblings = [{}, {}, {}];
    const base = { name: 'Đinh Thị Hạnh', parentName: 'Đinh Văn Hòa', siblings };
    assert.match(describeChildOrder({ ...base, index: 1, asked: null }), /^Theo dữ liệu gia phả hiện tại, Đinh Thị Hạnh là con thứ 2 trong 3 người con của Đinh Văn Hòa/);
    assert.match(describeChildOrder({ ...base, index: 0, asked: 'first' }), /^Đúng\. .*con thứ 1 \(con cả\)/);
    assert.match(describeChildOrder({ ...base, index: 0, asked: 'last' }), /^Không\./);
    assert.match(describeChildOrder({ ...base, siblings: [{}], index: 0, asked: null }), /\(con một\)/);
});
