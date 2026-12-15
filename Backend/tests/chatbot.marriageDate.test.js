// "X cưới năm nào?": đọc marriage_date của đúng gia đình; chưa ghi thì nói rõ.
const test = require('node:test');
const assert = require('node:assert');
const parser = require('../src/modules/chatbot/intentParserService');
const { marriagesOf, parentsMarriage } = require('../src/modules/chatbot/marriageDateHandler');

test('nhận câu hỏi ngày cưới; câu phong tục không nhận', () => {
    for (const question of ['Chú Nam cưới năm nào?', 'Ngày cưới của bác Cường là ngày nào?', 'Ông Hưng kết hôn khi nào?', 'Đinh Văn Lâm cưới vợ khi nào?']) {
        assert.strictEqual(parser.parse(question).intent, 'marriage_date', question);
    }
    assert.strictEqual(parser.parse('Bố mẹ tôi cưới ngày nào?').entities.couple, 'parents');
    assert.strictEqual(parser.parse('Ông bà ngoại cưới năm nào?').entities.couple, 'maternal');
    for (const question of ['Nên cưới vào năm nào?', 'Chú Nam lấy ai?', 'Cô tôi lấy chồng chưa?']) {
        assert.notStrictEqual(parser.parse(question).intent, 'marriage_date', question);
    }
});

test('ngày cưới, chưa ghi ngày, ly hôn', () => {
    const person = (id, display_name) => ({ id, display_name });
    const graph = {
        people: new Map([person(1, 'Cha'), person(2, 'Mẹ'), person(3, 'Con'), person(4, 'Vợ cũ')].map((p) => [p.id, p])),
        families: new Map([
            [10, { id: 10, father_id: 1, mother_id: 2, marriage_date: new Date(1985, 2, 4) }],
            [11, { id: 11, father_id: 1, mother_id: 4, relationship_status: 'divorced' }],
        ]),
        adjacency: new Map([[3, [{ type: 'father', to: 1 }, { type: 'mother', to: 2 }]]]),
    };
    assert.deepStrictEqual(marriagesOf(graph, 1).map((line) => line.text), [
        'Cha và Mẹ cưới ngày 04/03/1985.',
        'Gia phả chưa ghi ngày cưới của Cha và Vợ cũ (đã ly hôn).',
    ]);
    assert.strictEqual(parentsMarriage(graph, 3)[0].text, 'Cha và Mẹ cưới ngày 04/03/1985.');
});
