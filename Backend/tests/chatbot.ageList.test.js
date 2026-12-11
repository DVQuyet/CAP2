// "Ai trên 80 tuổi?", "Ai tuổi Thìn?", "Ai lớn tuổi hơn X?": liệt kê người còn sống theo tuổi.
const test = require('node:test');
const assert = require('node:assert');
const parser = require('../src/modules/chatbot/intentParserService');
const { describeAgeList } = require('../src/modules/chatbot/ageListHandler');

const filterOf = (question) => {
    const parsed = parser.parse(question);
    assert.strictEqual(parsed.intent, 'age_list', question);
    return parsed.entities.filter;
};

test('đọc được các kiểu lọc, có dấu và không dấu', () => {
    assert.deepStrictEqual(filterOf('Trong họ ai trên 80 tuổi?'), { type: 'over', value: 80, inclusive: false });
    assert.deepStrictEqual(filterOf('Ai từ 60 tuổi trở lên?'), { type: 'over', value: 60, inclusive: true });
    assert.deepStrictEqual(filterOf('Trong họ có ai dưới 10 tuổi không?'), { type: 'under', value: 10 });
    assert.deepStrictEqual(filterOf('Năm nay ai tròn 70 tuổi?'), { type: 'turning', value: 70 });
    assert.deepStrictEqual(filterOf('Có ai tuổi con rắn không?'), { type: 'zodiac', branch: 5 });
    assert.deepStrictEqual(filterOf('ai tren 60 tuoi'), { type: 'over', value: 60, inclusive: false });
    assert.strictEqual(filterOf('Ai cùng tuổi với tôi?').person.self, true);
    assert.deepStrictEqual(filterOf('Ai lớn tuổi hơn ông Hưng?').person.names, ['ông Hưng', 'Hưng']);
});

test('so hai người, xếp hạng, tra tên giữ nguyên ý định cũ', () => {
    for (const question of ['Ai lớn tuổi hơn, bố tôi hay chú Nam?', 'Ai lớn tuổi nhất?', 'Có ai tên Hùng không?', 'Chú Nam tuổi con gì?']) {
        assert.notStrictEqual(parser.parse(question).intent, 'age_list', question);
    }
});

const person = (id, display_name, birth_date, extra = {}) => ({ id, display_name, birth_date, is_living: 1, ...extra });
const people = [
    person(1, 'Cụ', '1940-03-01'),
    person(2, 'Đã mất', '1930-03-01', { is_living: 0 }),
    person(3, 'Chưa rõ', null),
    person(4, 'Sắp sinh nhật', '1946-12-30'),
    person(5, 'Trẻ', '2000-01-10'),
];
const now = new Date(2026, 5, 1);

test('chỉ tính người còn sống; tuổi trừ khi chưa tới sinh nhật; nói rõ người thiếu ngày sinh', () => {
    const over = describeAgeList(people, { type: 'over', value: 79, inclusive: false }, { now });
    assert.deepStrictEqual(over.people.map((item) => item.id), [1]);
    assert.match(over.answer, /1 người còn sống chưa ghi ngày sinh/);
    assert.deepStrictEqual(describeAgeList(people, { type: 'turning', value: 80 }, { now }).people.map((item) => item.id), [4]);
});

test('con giáp theo năm âm lịch; so với một người không tính chính người đó', () => {
    // 10/01/2000 còn trước Tết Canh Thìn nên thuộc tuổi Mão.
    assert.deepStrictEqual(describeAgeList(people, { type: 'zodiac', branch: 3 }, { now }).people.map((item) => item.id), [5]);
    const older = describeAgeList(people, { type: 'older', person: {} }, { now, reference: people[3] });
    assert.deepStrictEqual(older.people.map((item) => item.id), [1]);
    assert.match(describeAgeList(people, { type: 'older', person: {} }, { now, reference: people[2] }).answer, /chưa ghi ngày sinh của Chưa rõ/);
});
