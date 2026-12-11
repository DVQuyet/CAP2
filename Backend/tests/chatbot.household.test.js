// "Nhà X có mấy người?": trả gia đình của X, không phải tổng số thành viên cả dòng họ.
const test = require('node:test');
const assert = require('node:assert');
const parser = require('../src/modules/chatbot/intentParserService');
const { describeHousehold } = require('../src/modules/chatbot/householdHandler');

test('câu hỏi gia đình của một người, có dấu và không dấu', () => {
    for (const question of ['Nhà chú Nam có mấy người?', 'Gia đình tôi gồm những ai?', 'Gia đình ông Hòa có bao nhiêu thành viên?', 'Nhà ông nội tôi có bao nhiêu người?', 'nha chu nam co may nguoi']) {
        assert.strictEqual(parser.parse(question).intent, 'household', question);
    }
    const kids = parser.parse('Nhà chú Nam có mấy người con trai?');
    assert.strictEqual(kids.intent, 'list_children');
    assert.deepStrictEqual(kids.entities.targetName, ['chú Nam', 'Nam']);
    assert.strictEqual(kids.entities.childFilter, 'son');
});

test('đếm cả dòng họ, nhà thờ, bên nội ngoại, bên vợ không bị coi là gia đình một người', () => {
    for (const question of ['Dòng họ mình có mấy người?', 'Nhà thờ họ có mấy người?', 'Gia phả có bao nhiêu người?', 'Nhà ngoại tôi có mấy người?', 'Nhà vợ tôi có mấy người?']) {
        assert.notStrictEqual(parser.parse(question).intent, 'household', question);
    }
});

function graph() {
    const person = (id, display_name, gender, year, extra = {}) => ({ id, display_name, gender, birth_date: `${year}-05-05`, is_living: 1, ...extra });
    const people = [person(1, 'Cha', 1, 1960), person(2, 'Mẹ', 2, 1962), person(3, 'Anh', 1, 1985), person(4, 'Em', 2, 1990), person(5, 'Vợ cũ', 2, 1986), person(6, 'Vợ', 2, 1988), person(7, 'Bé', 1, 2015), person(8, 'Lẻ', 1, 1990)];
    const families = [
        { id: 10, father_id: 1, mother_id: 2 },
        { id: 11, father_id: 3, mother_id: 5, relationship_status: 'divorced' },
        { id: 12, father_id: 3, mother_id: 6 },
    ];
    return {
        people: new Map(people.map((item) => [item.id, item])),
        families: new Map(families.map((item) => [item.id, item])),
        childrenByFamily: new Map([[10, [{ person_id: 3 }, { person_id: 4 }]], [12, [{ person_id: 7 }]]]),
        adjacency: new Map([[4, [{ type: 'father', to: 1 }, { type: 'mother', to: 2 }]]]),
    };
}

test('người có vợ con: vợ hiện tại và các con, không tính vợ đã ly hôn', () => {
    const data = graph();
    const { answer, members } = describeHousehold(data, data.people.get(3));
    assert.deepStrictEqual(members.map((item) => item.id), [3, 6, 7]);
    assert.match(answer, /có 3 người/);
    assert.match(answer, /vợ: Vợ \(sinh 1988\)/);
    assert.doesNotMatch(answer, /Vợ cũ/);
});

test('người chưa lập gia đình: cha mẹ và anh chị em; không có dữ liệu thì không đoán', () => {
    const data = graph();
    const single = describeHousehold(data, data.people.get(4), { self: true });
    assert.deepStrictEqual(single.members.map((item) => item.id), [4, 1, 2, 3]);
    assert.match(single.answer, /gia đình bạn có 4 người/);
    assert.match(describeHousehold(data, data.people.get(8)).answer, /chưa ghi vợ\/chồng, con hay cha mẹ/);
});
