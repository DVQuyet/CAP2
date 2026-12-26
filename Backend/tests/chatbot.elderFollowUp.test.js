const test = require('node:test');
const assert = require('node:assert/strict');
const { ask } = require('../scripts/chatbot-e2e/ask');
const { rewritePronoun } = require('../src/modules/chatbot/conversationPronouns');

async function dialogue(session, ...turns) {
    for (const [question, expected] of turns) {
        const { status, body } = await ask(question, session);
        assert.equal(status, 200);
        assert.match(body.answer, expected, question + ' → ' + body.answer);
    }
}

for (const [i, [first, name, next, expected]] of [
    ['Ông nội của Đinh Văn Lâm là ai?', /Đinh Công Thành/, 'Còn vợ ông ấy?', /vợ của Đinh Công Thành là: Nguyễn Thị Lựu/],
    ['Ông ngoại của Phạm Minh Tuấn là ai?', /Đinh Công Thành/, 'Vợ ông đó là ai?', /vợ của Đinh Công Thành là: Nguyễn Thị Lựu/],
    ['Bà nội của Đinh Thị Linh là ai?', /Trần Thị Lan/, 'Còn chồng bà ấy?', /chồng của Trần Thị Lan là: Đinh Văn Hòa/],
    ['Ông bà nội của Đinh Văn Nam là ai?', /Đinh Văn Bình, Hoàng Thị Nga/, 'Còn vợ ông này?', /vợ của Đinh Văn Bình là: Hoàng Thị Nga/],
    ['Cô của Đinh Thị Hạnh là ai?'.normalize('NFD'), /Đinh Thị Mai/, 'Còn chồng cô ấy?', /chồng của Đinh Thị Mai là: Phạm Văn Đức/],
    ['Chú của Đinh Văn Nam là ai?', /Đinh Văn Phúc/, 'Chú kia sinh năm nào?', /Đinh Văn Phúc sinh ngày 12.12.1975/],
].entries()) {
    test(`${first} → ${next} theo người thân vừa trả lời dù cùng giới tính`, () =>
        dialogue(`elder-same-gender-${i}`, [first, name], [next, expected]));
}

for (const [i, [next, options, choice, expected]] of [
    ['Còn chồng bác ấy?', /5 người hợp với .*Đinh Thị Mai/, 'Đinh Thị Mai'.normalize('NFD'), /chồng của Đinh Thị Mai là: Phạm Văn Đức/],
    ['Còn vợ bác trai này?', /2 người hợp với .*Đinh Văn Hòa, Phạm Văn Đức/, '2', /vợ của Phạm Văn Đức là: Đinh Thị Mai/],
].entries()) {
    test(`${next} chỉ hỏi lại giữa các bác rồi dùng lựa chọn`, () =>
        dialogue(`elder-choice-${i}`, ['Bác của Đinh Văn Lâm là ai?', /Đinh Văn Hòa, Phạm Văn Đức/], [next, options], [choice, expected]));
}

test('“dì ấy” chỉ dì vừa trả lời, không đổi chủ thể khi hỏi về người khác hoặc thiếu đời', () => {
    const subject = { id: 1, name: 'Vũ Hà', gender: 2, generation: 4 };
    const aunt = { id: 2, name: 'Vũ Hạ', gender: 2, generation: 3 };
    const memory = { lastSubject: subject, lastAnswerPeople: [aunt], lastQuestion: 'Dì của Vũ Hà là ai?' };
    const resolve = (question, patch = {}) => rewritePronoun(question, { ...memory, ...patch }).person.id;
    assert.equal(resolve('Chồng dì ấy là ai?'), 2);
    assert.equal(resolve('Chồng cô ấy là ai?'), 1);
    assert.equal(resolve('Mẹ cô bé ấy là ai?', { lastQuestion: 'Cô của Vũ Hà là ai?' }), 1);
    assert.equal(resolve('Chồng dì ấy là ai?', { lastAnswerPeople: [{ ...aunt, generation: null }] }), 1);
});

for (const [i, reference] of ['bác kia', 'bác vừa nhắc', 'bác vừa nói đến'.normalize('NFD'), 'người kia'].entries()) {
    test(`“${reference}” hỏi lại giữa các bác trước khi tìm chồng`, () =>
        dialogue(`elder-neutral-${i}`,
            ['Bác của Đinh Văn Lâm là ai?', /Đinh Văn Hòa, Phạm Văn Đức/],
            [`Còn chồng ${reference}?`, /5 người hợp với .*Đinh Thị Mai/],
            ['Mai', /chồng của Đinh Thị Mai là: Phạm Văn Đức/]));
}

test('“bác lúc nãy” không chọn chủ thể nam khi có hai đáp án nữ', () =>
    dialogue('elder-neutral-recent',
        ['Vợ của Đinh Văn Hòa là ai?', /Trần Thị Lan, Lê Thị Cúc/],
        ['Còn chồng bác lúc nãy?', /2 người hợp với .*Trần Thị Lan, Lê Thị Cúc/],
        ['Cúc'.normalize('NFD'), /chồng của Lê Thị Cúc là: Đinh Văn Hòa/]));

test('“ổng” sau khi hỏi ông nội không trỏ về cháu trai', () =>
    dialogue('elder-contracted-grandfather',
        ['Ông nội của Đinh Văn Lâm là ai?', /Đinh Công Thành/],
        ['Ổng sinh năm nào?', /Đinh Công Thành sinh năm 1880/]));

test('“bả” sau khi hỏi bà nội không trỏ về cháu gái', () =>
    dialogue('elder-contracted-grandmother',
        ['Bà nội của Đinh Thị Linh là ai?', /Trần Thị Lan/],
        ['Còn chồng bả?', /chồng của Trần Thị Lan là: Đinh Văn Hòa/]));

for (const [i, [first, names, next, expected]] of [
    ['Ông nội tôi là ai?', /Đinh Văn Hòa/, 'Còn vợ ông nội ấy?', /vợ của Đinh Văn Hòa gồm: Trần Thị Lan, Lê Thị Cúc/],
    ['Bà nội của Đinh Thị Linh là ai?', /Trần Thị Lan/, 'Còn chồng bà nội đó?'.normalize('NFD'), /chồng của Trần Thị Lan là: Đinh Văn Hòa/],
    ['Ông ngoại của Phạm Minh Tuấn là ai?', /Đinh Công Thành/, 'Còn vợ ông ngoại vừa nhắc?', /vợ của Đinh Công Thành là: Nguyễn Thị Lựu/],
    ['Ông bà ngoại của Phạm Minh Tuấn là ai?', /Đinh Công Thành, Nguyễn Thị Lựu/, 'Còn chồng bà ngoại này?', /chồng của Nguyễn Thị Lựu là: Đinh Công Thành/],
].entries()) {
    test(`${next} giữ trọn cách gọi và đúng bên nội ngoại`, () =>
        dialogue(`elder-side-${i}`, [first, names], [next, expected]));
}

for (const [i, [first, expected]] of [
    ['Ông nội của Đinh Văn Nam là ai?', /Đinh Văn Bình/],
    ['Ông ngoại của Đinh Văn Nam là ai?', /chưa có thông tin/],
    ['Bà ngoại của Phạm Minh Tuấn là ai?', /Nguyễn Thị Lựu/],
].entries()) {
    test(`không tự nhận một người là ông ngoại sau “${first}”`, () =>
        dialogue(`elder-side-mismatch-${i}`, [first, expected],
            ['Còn vợ ông ngoại kia?', /Chưa rõ “ông ngoại kia” .*tên/]));
}

for (const [i, [first, next]] of [
    ['Dì của Đinh Thị Linh là ai?', 'Còn chồng dì ấy?'],
    ['Chú của Đinh Văn Lâm là ai?', 'Còn mẹ chú ấy?'],
    ['Ông ngoại của Đinh Văn Nam là ai?', 'Còn vợ ông ấy?'],
].entries()) {
    test(`${next} không quay về cháu hoặc người cũ khi lượt trước thiếu dữ liệu`, () =>
        dialogue(`elder-missing-${i}`,
            ['Vợ của Đinh Văn Hòa là ai?', /Trần Thị Lan, Lê Thị Cúc/],
            [first, /chưa có thông tin/],
            [next, /^Chưa rõ “.+” là ai.*tên[^\n]*$/],
            ['Vợ của Đinh Văn Lâm là ai?', /vợ của Đinh Văn Lâm là: Ngô Thị Hoa/]));
}

for (const [i, reference] of ['Hai người đó', 'Ông bà ấy', 'Ông bà nội ấy', 'Hai cụ này'].entries()) {
    test(`“${reference} có mấy con?” không đếm con của cháu`, () =>
        dialogue(`elder-pair-${i}`,
            ['Ông bà nội của Đinh Văn Nam là ai?', /Đinh Văn Bình, Hoàng Thị Nga/],
            [`${reference} có mấy con?`, /Bạn muốn xem con của ai\?[\s\S]*Đinh Văn Bình[\s\S]*Hoàng Thị Nga/],
            ['Nga', /Hoàng Thị Nga có 2 con: Đinh Văn Lâm, Đinh Văn Phúc/]));
}

test('“hai bác đó” sau danh sách năm người cần chọn trước khi đếm con', () =>
    dialogue('elder-bac-pair',
        ['Bác của Đinh Văn Lâm là ai?', /Đinh Văn Hòa, Phạm Văn Đức/],
        ['Hai bác đó có mấy con?', /Bạn muốn xem con của ai\?[\s\S]*Đinh Thị Mai/],
        ['3', /Đinh Thị Mai có 1 con: Phạm Minh Tuấn/]));

test('không gán ông bà ngoại cho câu hỏi vừa nêu ông bà nội', () =>
    dialogue('elder-wrong-pair',
        ['Ông bà nội của Đinh Văn Nam là ai?', /Đinh Văn Bình, Hoàng Thị Nga/],
        ['Ông bà ngoại ấy có mấy con?', /Chưa rõ “Ông bà ngoại ấy”/]));

for (const [i, [first, result]] of [
    ['Ông bà ngoại của Đinh Văn Nam là ai?', /chưa có thông tin/],
    ['Chú của Đinh Văn Nam là ai?', /Đinh Văn Phúc/],
].entries()) {
    test(`không suy ra một cặp khi thiếu người sau “${first}”`, () =>
        dialogue(`elder-incomplete-pair-${i}`, [first, result], ['Hai người đó có mấy con?', /Chưa rõ bạn muốn hỏi về hai người nào/]));
}
