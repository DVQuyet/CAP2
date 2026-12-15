// Đếm người trùng tên, tên bắt đầu bằng chữ, quê gõ không dấu, quê nội/ngoại.
const test = require('node:test');
const assert = require('node:assert');
const parser = require('../src/modules/chatbot/intentParserService');
const { describeMemberList } = require('../src/modules/chatbot/memberListHandler');

test('nhận câu', () => {
    const counted = parser.parse('Có mấy người tên Hùng?');
    assert.strictEqual(counted.intent, 'person_exists');
    assert.ok(counted.entities.targetName.includes('Hùng'));
    assert.strictEqual(parser.parse('Trong họ ai tên bắt đầu bằng chữ H?').entities.letter, 'H');
    assert.strictEqual(parser.parse('Quê ngoại tôi ở đâu?').entities.side, 'maternal');
    assert.strictEqual(parser.parse('Có bao nhiêu người trong họ?').intent, 'stats_count');
});

test('chữ đầu so đúng dấu; quê gõ không dấu vẫn khớp, có dấu thì so đúng dấu', () => {
    const people = new Map([
        { id: 1, display_name: 'Trần Văn Đức', first_name: 'Đức', hometown: 'Đức Thọ, Hà Tĩnh' },
        { id: 2, display_name: 'Trần Văn Dũng', hometown: 'Hà Tỉnh' },
    ].map((p) => [p.id, p]));
    const ask = (entities) => describeMemberList({ people }, entities, 2026).people.map((p) => p.id);
    assert.deepStrictEqual(ask({ kind: 'initial', letter: 'D' }), [2]);
    assert.deepStrictEqual(ask({ kind: 'initial', letter: 'đ' }), [1]);
    assert.deepStrictEqual(ask({ kind: 'hometown', place: 'Hà Tĩnh' }), [1]);
    assert.deepStrictEqual(ask({ kind: 'hometown', place: 'ha tinh' }).sort(), [1, 2]);
});
