const test = require('node:test');
const assert = require('node:assert/strict');
const { ask } = require('../scripts/chatbot-e2e/ask');

const father = 'Cha của Đinh Văn Hùng là ai?';
const lan = /mẹ của Đinh Văn Hùng là: Trần Thị Lan/;
const cuc = /mẹ của Đinh Văn Hùng là: Lê Thị Cúc/;

async function reply(session, message) {
    const { status, body } = await ask(message, session);
    assert.equal(status, 200);
    return body;
}

for (const [i, [question, choice, follow, expected]] of [
    [father, '1', 'Còn mẹ?', lan],
    [father, '2', 'Còn mẹ thì sao?'.normalize('NFD'), cuc],
    ['Cha của Hùng là ai?', '2', 'con me thi sao', cuc],
    ['Vợ của Đinh Văn Hùng là ai?', '2', 'Thế còn mẹ?', cuc],
].entries()) {
    test('Giữ đúng người khi chỉ đổi quan hệ: ' + question + ' → ' + choice + ' → ' + follow, async () => {
        const session = 'numeric-follow-' + i;
        assert.equal((await reply(session, question)).clarification.options.length, 2);
        assert.equal((await reply(session, choice)).intent, 'relationship_expression');
        assert.match((await reply(session, follow)).answer, expected);
        assert.match((await reply(session, 'Còn mẹ của Đinh Văn Nam?')).answer, /Ngô Thị Hoa/);
    });
}

test('Chọn lại rồi hỏi lược hai lần theo lựa chọn mới', async () => {
    const session = 'numeric-follow-retry';
    for (const text of [father, '2', 'Ý tôi là số 1']) await reply(session, text);
    assert.match((await reply(session, 'Còn mẹ?')).answer, lan);
    assert.match((await reply(session, 'Còn vợ?')).answer, /vợ của Đinh Văn Hùng là: Vũ Thị Thu/);
});

for (const [i, invalid] of ['0', '3', 'số 99', 'người thứ 3', '-1', '1.2', 'số 1965', 'Ý tôi là -1'].entries()) {
    test('Số sai không làm mất danh sách hoặc chọn nhầm: ' + invalid, async () => {
        const session = 'numeric-invalid-' + i;
        const initial = await reply(session, father);
        const retry = await reply(session, invalid);
        assert.deepEqual(retry.clarification?.options, initial.clarification.options);
        assert.match(retry.answer, /chọn từ 1 đến 2/);
        await reply(session, '2');
        assert.match((await reply(session, 'Còn mẹ?')).answer, cuc);
    });
}

test('Nhập sai nhiều lần khi chọn cách gọi, chọn tiếp rồi hỏi bằng đại từ', async () => {
    const session = 'numeric-term';
    const first = await reply(session, 'con dau cua ong binh la ai');
    assert.equal(first.clarification.kind, 'ambiguous_term');
    for (const text of ['0', '3', 'số 12']) {
        assert.deepEqual((await reply(session, text)).clarification, { ...first.clarification,
            question: 'Số thứ tự chưa hợp lệ. Bạn hãy chọn từ 1 đến 2.' });
    }
    assert.match((await reply(session, '2')).answer, /con dâu của Đinh Văn Bình là: Ngô Thị Hoa/);
    assert.match((await reply(session, 'Bà ấy sinh năm nào?')).answer, /Ngô Thị Hoa sinh ngày 14.02.1972/);
});

for (const [i, choice] of ['1965', 'sinh 1965', 'người số 2', 'Mình chọn số 2'.normalize('NFD')].entries()) {
    test('Phân biệt năm sinh và số thứ tự: ' + choice, async () => {
        const session = 'numeric-year-' + i;
        await reply(session, father);
        assert.match((await reply(session, choice)).answer, /cha của Đinh Văn Hùng là: Đinh Văn Hòa/);
        assert.match((await reply(session, 'Còn mẹ?')).answer, cuc);
    });
}

for (const [i, text] of ['2', 'người thứ 2', 'Ý tôi là số 1', 'Mình chọn lại số 2', 'Tôi chọn nhầm'].entries()) {
    test('Không có danh sách để chọn: ' + text, async () => {
        const session = 'numeric-missing-' + i;
        const other = 'numeric-other-' + i;
        await reply(other, father);
        const body = await reply(session, text);
        assert.match(body.answer, /chưa có danh sách.*gửi lại câu hỏi/i);
        assert.doesNotMatch(body.answer, /Hùng|Hòa/);
        assert.equal(body.clarification, undefined);
        assert.match((await reply(other, '2')).answer, /Đinh Văn Hòa/);
    });
}

test('Số rời sau đáp án không tự đổi người hoặc làm mất chủ thể câu hỏi', async () => {
    const session = 'numeric-completed';
    await reply(session, father);
    await reply(session, '1');
    assert.match((await reply(session, '2')).answer, /chưa có danh sách/i);
    assert.match((await reply(session, 'Còn mẹ?')).answer, lan);
});

const childQuestion = 'con dau cua ong binh la ai';
const eldest = /con cả của Đinh Văn Bình là Đinh Văn Lâm/;
const daughterInLaw = /con dâu của Đinh Văn Bình là: Ngô Thị Hoa/;
const wife = /vợ của Đinh Văn Bình là: Hoàng Thị Nga/;
for (const [i, [choice, follow, expected]] of [
    ['1', 'Còn vợ?', wife],
    ['2', 'Còn vợ?', wife],
    ['1', 'Còn con dâu?', daughterInLaw],
    ['2', 'Còn con đầu?'.normalize('NFD'), eldest],
    ['2', 'Con cả thì sao?', eldest],
].entries()) {
    test('Giữ chủ thể sau chọn cách gọi ' + choice + ' → ' + follow, async () => {
        const session = 'numeric-child-' + i;
        await reply(session, childQuestion);
        assert.match((await reply(session, choice)).answer, choice === '1' ? eldest : daughterInLaw);
        assert.match((await reply(session, follow)).answer, expected);
    });
}

test('Câu nối không dấu vẫn phải hỏi con đầu hay con dâu của đúng người', async () => {
    const session = 'numeric-child-plain';
    await reply(session, childQuestion);
    await reply(session, '2');
    assert.equal((await reply(session, 'con con dau thi sao')).clarification?.kind, 'ambiguous_term');
    assert.match((await reply(session, '1')).answer, eldest);
});

test('Đính chính cách gọi ngay khi đang chọn, rồi chọn lại sau đáp án', async () => {
    const session = 'numeric-child-retry';
    await reply(session, childQuestion);
    assert.match((await reply(session, 'Ý tôi là số 2')).answer, daughterInLaw);
    assert.match((await reply(session, 'Không phải số 2 mà là số 1')).answer, eldest);
    assert.match((await reply(session, 'Còn vợ?')).answer, wife);
    assert.match((await reply(session, 'Ý tôi là số 2')).answer, /chưa có danh sách/i);
});

test('Đổi cách gọi giữ nguyên trường năm sinh và không nhận số âm', async () => {
    const session = 'numeric-child-birth';
    await reply(session, 'con dau cua ong binh sinh nam nao');
    assert.match((await reply(session, '1')).answer, /Đinh Văn Lâm sinh ngày 07.07.1970/);
    const retry = await reply(session, 'Ý tôi là -2');
    assert.equal(retry.clarification?.kind, 'ambiguous_term');
    assert.doesNotMatch(retry.answer, /người nào/);
    assert.match((await reply(session, '2')).answer, /Ngô Thị Hoa sinh ngày 14.02.1972/);
});

test('Chọn nhầm cha hoặc bà, hỏi lại đúng danh sách cách gọi', async () => {
    const session = 'numeric-term-reopen';
    const initial = await reply(session, 'ba toi la ai');
    assert.match((await reply(session, '1')).answer, /Đinh Văn Hùng/);
    const retry = await reply(session, 'Cho tôi chọn lại');
    assert.equal(retry.clarification?.kind, 'ambiguous_term');
    assert.deepEqual(retry.clarification.options.map(o => o.label), initial.clarification.options.map(o => o.label));
    assert.match((await reply(session, '2')).answer, /Trần Thị Lan/);
    assert.match((await reply(session, 'Bà ấy sinh năm nào?')).answer, /chưa ghi ngày sinh của Trần Thị Lan/);
});

for (const [i, [field, choice, follow, expected]] of [
    ['nam', '1', 'Còn con dâu?', /Ngô Thị Hoa sinh ngày 14.02.1972/],
    ['ngay', '2', 'Còn con đầu?'.normalize('NFD'), /Đinh Văn Lâm sinh ngày 07.07.1970/],
    ['nam', '2', 'Con cả thì sao?', /Đinh Văn Lâm sinh ngày 07.07.1970/],
].entries()) {
    test('Hỏi tiếp cùng trường sinh ' + field + ' sau chọn ' + choice + ' → ' + follow, async () => {
        const session = 'numeric-birth-field-' + i;
        await reply(session, 'con dau cua ong binh sinh ' + field + ' nao');
        await reply(session, choice);
        assert.match((await reply(session, follow)).answer, expected);
    });
}

test('Cách gọi vẫn mơ hồ khi hỏi tiếp năm sinh thì giữ nguyên hai cách đọc', async () => {
    const session = 'numeric-birth-field-plain';
    await reply(session, 'con dau cua ong binh sinh nam nao');
    await reply(session, '1');
    assert.equal((await reply(session, 'con con dau thi sao')).clarification?.kind, 'ambiguous_term');
    assert.match((await reply(session, '2')).answer, /Ngô Thị Hoa sinh ngày 14.02.1972/);
});
