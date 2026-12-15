// Em út / người lớn nhất trong anh chị em, và đếm con của một người.
const test = require('node:test');
const assert = require('node:assert');
const parser = require('../src/modules/chatbot/intentParserService');
const { describeSiblingRank, describeSiblingsBySex } = require('../src/modules/chatbot/siblingRankHandler');
const { selfOrNamedPerson } = require('../src/modules/chatbot/selfTarget');

test('nhận câu thứ bậc anh chị em và đếm con', () => {
    const youngest = parser.parse('Ai là em út của bố tôi?');
    assert.strictEqual(youngest.intent, 'sibling_rank');
    assert.strictEqual(youngest.entities.order, 'last');
    assert.strictEqual(parser.parse('Anh em tôi ai lớn nhất?').entities.order, 'first');
    assert.strictEqual(parser.parse('Trong anh em của ông Hòa ai trẻ nhất?').entities.order, 'last');
    const counted = parser.parse('Con trai của bố tôi có mấy người?');
    assert.strictEqual(counted.intent, 'list_children');
    assert.strictEqual(counted.entities.childFilter, 'son');
    assert.ok(counted.entities.count);
    assert.deepStrictEqual(parser.parse('Con cả của tôi là ai?').entities.targetName, ['tôi']);
    assert.notStrictEqual(parser.parse('Ai lớn tuổi nhất trong họ?').intent, 'sibling_rank');
});

test('con út thì không có em; không ghi cha mẹ thì nói chưa thấy', () => {
    const people = new Map([1, 2, 3].map((id) => [id, { id, display_name: `Người ${id}`, birth_date: `199${id}-01-01` }]));
    const graph = {
        people,
        families: new Map([[10, { id: 10, father_id: 3 }]]),
        childrenByFamily: new Map([[10, [{ person_id: 1 }, { person_id: 2 }]]]),
    };
    const ask = (id, entities) => describeSiblingRank(graph, people.get(id), entities).answer;
    assert.match(ask(1, { order: 'last', youngerOnly: true }), /em út của Người 1 là Người 2/);
    assert.match(ask(2, { order: 'last', youngerOnly: true }), /Người 2 là con út/);
    assert.match(ask(3, { order: 'first' }), /chưa thấy anh chị em/);
});

test('hỏi về "tôi" khi chưa liên kết hồ sơ thì mời chọn người', async () => {
    const result = await selfOrNamedPerson(() => assert.fail('không được tra tên "tôi"'), { parsed: { intent: 'list_children', entities: { targetName: ['tôi'] } } });
    assert.strictEqual(result.target, null);
    assert.ok(result.reply.needsPersonSelection);
});

test('anh em trai / chị em gái: lọc giới tính, không tính chính người được hỏi', () => {
    assert.strictEqual(parser.parse('Bố tôi có mấy anh em trai?').entities.gender, 1);
    assert.strictEqual(parser.parse('Chị em gái của tôi gồm những ai?').entities.gender, 2);
    const people = new Map([[1, 1], [2, 1], [3, 2], [4, 1]].map(([id, gender]) => [id, { id, gender, display_name: `Người ${id}` }]));
    const graph = {
        people,
        families: new Map([[10, { id: 10, father_id: 4 }]]),
        childrenByFamily: new Map([[10, [{ person_id: 1 }, { person_id: 2 }, { person_id: 3 }]]]),
    };
    assert.deepStrictEqual(describeSiblingsBySex(graph, people.get(1), 1).found.map((p) => p.id), [2]);
    assert.match(describeSiblingsBySex(graph, people.get(3), 2).answer, /chưa thấy chị em gái/);
});
