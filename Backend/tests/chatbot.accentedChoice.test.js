const test = require('node:test');
const assert = require('node:assert/strict');
const { ask } = require('../scripts/chatbot-e2e-check');
const { DATASETS } = require('../scripts/chatbot-e2e/datasets');
const { chooseOption } = require('../src/modules/chatbot/clarificationService');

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

test('hỏi không dấu, chọn Hải rồi hỏi vợ ông ấy vẫn theo đúng người cha', async (t) => {
    const family = structuredClone(DATASETS.dinh);
    for (const [id, name] of [[10, 'Hải'], [12, 'Hài']]) {
        const person = family.people.find((item) => item.id === id);
        person.first_name = name;
        person.display_name = `Đinh Văn ${name}`;
    }
    DATASETS.hai = family;
    t.after(() => { delete DATASETS.hai; });
    const reply = async (question) => (await ask(question, 'accented-hai', 'hai')).body;
    const initial = await reply('Dinh Van Hai la gi cua toi');
    assert.deepEqual(initial.clarification.options.map((item) => item.id), [10, 12]);
    assert.match((await reply('Hải')).answer, /^Đinh Văn Hải là cha của bạn/);
    assert.match((await reply('Vợ ông ấy là ai?')).answer, /vợ của Đinh Văn Hải là: Vũ Thị Thu/);
});
