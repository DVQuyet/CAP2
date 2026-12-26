const test = require('node:test');
const assert = require('node:assert/strict');
const { ask } = require('../scripts/chatbot-e2e-check');
const { DATASETS } = require('../scripts/chatbot-e2e/datasets');
const { chooseOption } = require('../src/modules/chatbot/clarificationService');

const { clearClanCache } = require('../src/modules/chatbot/relationshipEngine');

const options = ['Đinh Văn Hải', 'Đinh Văn Hài', 'Đinh Văn Nam'].map((label, id) => ({ label, id }));

test('tên có dấu khác số thứ tự, kể cả dấu tách rời và lời chọn có từ đệm', () => {
    for (const reply of ['Hải', 'HẢI'.normalize('NFD'), 'tôi chọn Hải', 'là Hải']) {
        assert.equal(chooseOption(reply, options).option?.id, 0, reply);
    }
    for (const reply of ['2', 'số 2', 'người thứ hai', 'nguoi thu hai']) {
        assert.equal(chooseOption(reply, options).option?.id, 1, reply);
    }
    assert.equal(chooseOption('Hải', options.slice(2)).status, 'none');
});

function familyWithNames(t, key, father, uncle) {
    const family = structuredClone(DATASETS.dinh);
    for (const [id, name] of [[10, father], [12, uncle]]) {
        const person = family.people.find((item) => item.id === id);
        person.first_name = name;
        person.display_name = `Đinh Văn ${name}`;
    }
    DATASETS[key] = family;
    t.after(() => {
        clearClanCache(family.clanId);
        delete DATASETS[key];
    });
    return async (question, session = key) => (await ask(question, session, key)).body;
}

test('hỏi không dấu, chọn Hải rồi hỏi vợ ông ấy vẫn theo đúng người cha', async (t) => {
    const reply = familyWithNames(t, 'accented-hai', 'Hải', 'Hài');
    const initial = await reply('Dinh Van Hai la gi cua toi');
    assert.deepEqual(initial.clarification.options.map((item) => item.id), [10, 12]);
    const retry = await reply('hai');
    assert.deepEqual(retry.clarification?.options.map((item) => item.id), [10, 12]);
    assert.match((await reply('Hải')).answer, /^Đinh Văn Hải là cha của bạn/);
    assert.match((await reply('Vợ ông ấy là ai?')).answer, /vợ của Đinh Văn Hải là: Vũ Thị Thu/);

    await reply('Dinh Van Hai la gi cua toi', 'partial-hai');
    assert.match((await reply('Dinh Van Hài', 'partial-hai')).answer, /^Đinh Văn Hài là chú của bạn/);
    assert.match((await reply('Mẹ ông ấy là ai?', 'partial-hai')).answer, /mẹ của Đinh Văn Hài là: Lê Thị Cúc/);
});

test('hỏi lại khi số viết bằng chữ cũng có thể là tên người khác trong danh sách', () => {
    for (const reply of ['hai', 'tôi chọn hai', 'là hai']) {
        const result = chooseOption(reply, options);
        assert.equal(result.status, 'ambiguous', reply);
        assert.deepEqual(result.options.map((item) => item.id), [0, 1]);
    }
    const five = [...options, { id: 3, label: 'Lê An' }, { id: 4, label: 'Lê Bình' }];
    assert.deepEqual(chooseOption('Nam', five).options?.map((item) => item.id), [2, 4]);
    assert.equal(chooseOption('thứ năm', five).option?.id, 4);
    assert.equal(chooseOption('số hai', options).option?.id, 1);
    assert.equal(chooseOption('hai', options.slice(1).reverse()).option?.id, 1);
    assert.equal(chooseOption('hai', five.slice(2)).option?.id, 3);
});

test('thiếu dấu họ và đệm vẫn phân biệt tên chính có dấu khi điểm khớp ngang nhau', () => {
    assert.equal(chooseOption('Dinh Van Hải', options).option?.id, 0);
    assert.equal(chooseOption('Đinh Van Hài', options).option?.id, 1);
    assert.equal(chooseOption('Dinh Van Hai', options).status, 'ambiguous');
    assert.equal(chooseOption('Dinh Van Hãi', options).status, 'ambiguous');
    const duplicate = { id: 3, label: 'Đinh Văn Hải' };
    assert.deepEqual(chooseOption('Dinh Van Hải', [...options, duplicate]).options?.map((item) => item.id), [0, 3]);
});

test('không bỏ tên chính trùng từ đệm hay cách xưng hô khi chọn người', () => {
    for (const pair of [['Anh', 'Ánh'], ['Nam', 'Năm'], ['Đời', 'Đợi']]) {
        const people = pair.map((name, id) => ({ id, label: `Đinh Văn ${name}` }));
        assert.equal(chooseOption(`chọn ${pair[0]}`, people).option?.id, 0, pair[0]);
        assert.equal(chooseOption(people[1].label, people).option?.id, 1, pair[1]);
    }
    const terms = ['Bà cô', 'Ông cô'].map((label, id) => ({ id, label }));
    assert.equal(chooseOption('bà cô', terms).option?.id, 0);
});

test('chọn Anh hoặc Ánh rồi hỏi người thân của đúng người vừa chọn', async (t) => {
    const reply = familyWithNames(t, 'accented-anh', 'Anh', 'Ánh');
    const question = 'Dinh Van Anh la gi cua toi';
    assert.equal((await reply(question)).needsClarification, true);
    assert.match((await reply('chọn Anh')).answer, /^Đinh Văn Anh là cha của bạn/);
    assert.match((await reply('Vợ ông ấy là ai?')).answer, /vợ của Đinh Văn Anh là: Vũ Thị Thu/);

    assert.equal((await reply(question, 'uncle-anh')).needsClarification, true);
    assert.match((await reply('Đinh Văn Ánh', 'uncle-anh')).answer, /^Đinh Văn Ánh là chú của bạn/);
    assert.match((await reply('Mẹ ông ấy là ai?', 'uncle-anh')).answer, /mẹ của Đinh Văn Ánh là: Lê Thị Cúc/);
});
