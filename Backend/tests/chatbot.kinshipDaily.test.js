const test = require('node:test');
const assert = require('node:assert/strict');
const { ask, DATASETS } = require('../scripts/chatbot-e2e-check');
const engine = require('../src/modules/chatbot/relationshipEngine');
const { normalizeTyping } = require('../src/modules/chatbot/typingNormalizer');
const { parse } = require('../src/modules/chatbot/intentParserService');

const question = 'An là cháu gì của tôi?';
const count = 'Tôi có mấy đứa cháu?';
const family = DATASETS.dinh;
const CONTACT = /09\d{8}|@|Số 8 đường Mẫu/;

// Nam (21) và Mai (23) là cha mẹ của An (22). Thay người nối với gia đình 7
// để thử cả bên nội và bên ngoại, mỗi đồ thị dùng một clanId riêng.
function branch(clanId, parent, viewer, sibling) {
    const people = family.people.map((person) => ({ ...person, clan_id: clanId }));
    const families = family.families.map((row) => ({ ...row, clan_id: clanId }));
    const children = family.children.map((row) => row.family_id === 7 ? { ...row, person_id: parent } : row);
    if (sibling) {
        const { gender, older } = sibling;
        people.push({ ...people.find((p) => p.id === 21), id: viewer, gender,
            display_name: 'Đinh Minh Hà', first_name: 'Hà', birth_date: older ? '1990-01-01' : '2003-01-01' });
        children.push({ ...children.find((row) => row.family_id === 7), id: 190, person_id: viewer, sort_order: older ? 0 : 2 });
    }
    return { clanId, me: viewer, people, families, children, clan: { ...family.clan, id: clanId } };
}

test('cháu nội, ngoại và cháu bên anh chị em theo cả hai chiều trên đồ thị', async () => {
    const cases = [
        [21, 14, null, 'cháu nội', 'ông nội'],
        [23, 14, null, 'cháu ngoại', 'ông ngoại'],
        [21, 190, { gender: 1, older: true }, 'cháu', 'bác'],
        [21, 190, { gender: 1, older: false }, 'cháu', 'chú'],
        [21, 190, { gender: 2, older: false }, 'cháu', 'cô'],
        [23, 190, { gender: 1, older: false }, 'cháu', 'cậu'],
        [23, 190, { gender: 2, older: false }, 'cháu', 'dì'],
    ];
    for (const [i, [parent, viewer, sibling, label, called]] of cases.entries()) {
        const dataset = `daily-${i}`;
        DATASETS[dataset] = branch(9200 + i, parent, viewer, sibling);
        const { body } = await ask(question, dataset, dataset);
        assert.equal(body.planner.source, 'rule_parser');
        assert.equal(body.relationshipLabel, label);
        assert.equal(body.targetPerson.id, 22);
        assert.match(body.answer, new RegExp(`Đinh Văn An là ${label} của bạn.*gọi bạn bằng ${called}\\.`));
        assert.doesNotMatch(JSON.stringify(body), CONTACT);
        assert.ok(body.relationshipPath.length);
        const total = (await ask(count, `count-${i}`, dataset)).body;
        // Lâm (14) còn có hai cháu họ là Quyết và Linh. Anh chị em của Nam/Mai cùng đời với hai người này.
        assert.match(total.answer, sibling ? /bạn có 1 cháu.*Đinh Văn An/ : /bạn có 3 cháu.*cháu họ.*Đinh Văn An/);
        assert.deepEqual(total.personIds.sort((a, b) => a - b), sibling ? [22] : [18, 22, 101]);
    }
});

test('đếm không suy đoán khi chưa ghi nhận cháu, không nhận nhầm người khác là cháu', async () => {
    const empty = (await ask(count, 'empty-daily', 'accent')).body;
    assert.match(empty.answer, /chưa ghi nhận cháu.*cháu nội, cháu ngoại.*cháu họ/);
    assert.deepEqual(empty.personIds, []);
    assert.match((await ask('Hạnh là cháu gì của tôi?', 'not-grandchild')).body.answer, /Hạnh là cô của bạn/);
});

test('chỉ mở rộng a và e trong cụm, không sửa tên người', () => {
    assert.equal(normalizeTyping('a chị e của t gồm những ai'), 'anh chị em của tôi gồm những ai');
    assert.equal(normalizeTyping('Nguyễn Văn A và Trần Thị E'), 'Nguyễn Văn A và Trần Thị E');
    assert.equal(parse('an la chau gi cua toi').graphOnly, true);
    assert.equal(parse('a chi e cua toi gom nhung ai').entities.kinshipTerm, 'anh chị em');
});

test('bác trai và bác gái giữ đúng giới dù nhãn của đồ thị chỉ là bác', async () => {
    DATASETS.dailyBac = { ...DATASETS.le, me: 14 };
    for (const [term, gender] of [['bác trai', 1], ['bác gái', 2]]) {
        const { body } = await ask(`${term} tôi là ai?`, `daily-${gender}-bac`, 'dailyBac');
        assert.ok(body.people.length, body.answer);
        for (const person of body.people) assert.equal(DATASETS.le.people.find((p) => p.id === person.id).gender, gender);
    }
});

test('lọc cụ, kỵ theo giới và phía ở từng bước, giữ cả hai khi hỏi chung', async () => {
    for (const [i, [text, ids, dataset]] of [
        ['Cụ ông của tôi là ai?', [1]], ['Cụ bà nội tôi tên gì?', [2]],
        ['Cụ nội của tôi là ai?', [1, 2]], ['Bà cố ngoại của tôi là ai?', []],
        ['Ông cố tôi là ai?', [1], 'accentSouth'], ['Bà cố của mình là ai?', [2], 'accentSouth'],
        ['Ông sơ của Đinh Văn An là ai?', [1]], ['Bà sơ của Đinh Văn An là ai?', [2]],
        ['Cụ ông của Đinh Văn Nam là ai?', [1]], ['Bà cố của Đinh Văn Nam là ai?', [2]],
    ].entries()) {
        const { body } = await ask(text, `daily-ancestor-${i}`, dataset);
        assert.deepEqual(body.people.map((p) => p.id).sort(), ids, text);
    }
});

test('sai vai thì gợi ý, trùng tên thì hỏi lại và dùng đúng lựa chọn', async () => {
    const session = 'daily-which';
    const first = (await ask('Bà cô Hùng là ai?', session)).body;
    assert.ok(first.needsClarification);
    assert.match(first.answer, /1960[\s\S]*1965/);
    assert.match((await ask('2', session)).body.answer, /Hùng là chú của bạn/);
    const suggestion = (await ask('Ông chú Nam là ai?', 'daily-suggest', 'accent')).body;
    assert.match(suggestion.answer, /Trần Văn Nam là chú của bạn/);
    assert.equal(suggestion.targetPerson.id, 8);
    assert.deepEqual(suggestion.people.map((person) => person.id), [8]);
    assert.doesNotMatch(JSON.stringify(suggestion), CONTACT);
    assert.doesNotMatch((await ask('Bà cô Hạnh sinh ngày nào?', 'daily-date')).body.answer, /1962/);
});

test('một cách đọc có người thì dùng lại kết quả tra, không quét đồ thị lần thứ ba', async (t) => {
    const lookup = t.mock.method(engine, 'findPeopleByKinshipTerm');
    const { body } = await ask('Mợ tôi tên gì?', 'daily-once', 'le');
    assert.match(body.answer, /Võ Thị Lài/);
    assert.deepEqual(lookup.mock.calls.map((call) => call.arguments[1]).sort(), ['mẹ', 'mợ'].sort());
});
