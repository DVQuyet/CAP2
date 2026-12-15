// Câu đếm có phạm vi (nhà vợ, chi của một người, theo họ, trung bình) không còn trả tổng số cả gia phả.
const test = require('node:test');
const assert = require('node:assert');
const parser = require('../src/modules/chatbot/intentParserService');
const { describeSurname, describeAverage } = require('../src/modules/chatbot/scopedStatsHandler');
const { describeSpouseSide } = require('../src/modules/chatbot/householdHandler');

test('nhận đúng loại câu đếm', () => {
    assert.strictEqual(parser.parse('Nhà vợ tôi có mấy người?').entities.person.spouseSide, 'vợ');
    assert.strictEqual(parser.parse('Chi của ông Hòa có bao nhiêu người?').intent, 'descendant_count');
    assert.strictEqual(parser.parse('Chị của ông Hòa có bao nhiêu người?').intent, 'descendant_count'); // "Chi" bị sửa dấu thành "Chị"
    assert.strictEqual(parser.parse('Nhánh ông Bình có mấy người?').intent, 'descendant_count');
    assert.strictEqual(parser.parse('Có bao nhiêu người họ Lê?').entities.surname, 'Lê');
    assert.strictEqual(parser.parse('Tuổi trung bình của dòng họ là bao nhiêu?').entities.average, 'age');
    assert.strictEqual(parser.parse('Tuổi thọ trung bình là bao nhiêu?').entities.average, 'lifespan');
    for (const question of ['Dòng họ mình có bao nhiêu người?', 'Gia phả có mấy chi?', 'Có bao nhiêu người họ hàng?']) {
        const parsed = parser.parse(question);
        assert.notStrictEqual(parsed.intent, 'descendant_count', question);
        assert.ok(!parsed.entities.surname, question);
    }
});

test('đếm theo họ và trung bình tuổi', () => {
    const people = [
        { surname: 'Lê', is_living: 1, birth_date: '1990-01-01' },
        { display_name: 'Lê Thị Na', is_living: 1, birth_date: '2000-01-01' },
        { surname: 'Trần', is_living: 0, birth_date: '1900-01-01', death_date: '1970-01-01' },
        { surname: 'Trần', is_living: 1, birth_date: null },
    ];
    assert.match(describeSurname(people, 'lê'), /2 người họ Lê trong tổng số 4/);
    assert.match(describeAverage(people, 'age', { thisYear: 2026 }), /khoảng 31 tuổi.*2\/3 người/);
    assert.match(describeAverage(people, 'lifespan', { thisYear: 2026 }), /khoảng 70 tuổi.*1\/1 người/);
});

test('nhà vợ: cha mẹ và anh chị em của vợ', () => {
    const person = (id, display_name, gender) => ({ id, display_name, gender, is_living: 1 });
    const people = new Map([person(1, 'Chồng', 1), person(2, 'Vợ', 2), person(3, 'Bố vợ', 1), person(4, 'Em vợ', 1)].map((p) => [p.id, p]));
    const graph = {
        people,
        families: new Map([[10, { id: 10, father_id: 1, mother_id: 2 }], [11, { id: 11, father_id: 3, mother_id: null }]]),
        adjacency: new Map([[2, [{ type: 'father', to: 3 }]]]),
        childrenByFamily: new Map([[11, [{ person_id: 2 }, { person_id: 4 }]]]),
    };
    assert.match(describeSpouseSide(graph, people.get(1), 'chồng').answer, /chưa ghi chồng/);
    assert.match(describeSpouseSide(graph, people.get(1), 'vợ').answer, /nhà vợ bạn .*Vợ/);
});
