const test = require('node:test');
const assert = require('node:assert/strict');
const { ask } = require('../scripts/chatbot-e2e/ask');

const wife = 'Vợ của Đinh Văn Hùng là ai?';
const first = /vợ của Đinh Văn Hùng là: Vũ Thị Thu/;
const second = /chưa có thông tin vợ của Đinh Văn Hùng/;
const both = /2 người tên "Đinh Văn Hùng"/;

async function dialogue(session, ...turns) {
    for (const [question, expected] of turns) {
        const { status, body } = await ask(question, session);
        assert.equal(status, 200);
        assert.match(body.answer, expected, question + ' → ' + body.answer);
    }
}

for (const [i, [reply, answer]] of [
    ['Không phải người sinh 1960, mà là người sinh 1965', second],
    ['Không phải người sinh 1965, là người sinh 1960', first],
    ['Ý tôi là người thứ hai'.normalize('NFD'), second],
    ['khong phai so 2 ma la so 1', first],
    ['Ý tôi là hai', second],
].entries()) {
    test('Chọn đúng phần đính chính: ' + reply, () =>
        dialogue('correct-pending-' + i, [wife, both], [reply, answer]));
}

test('Không dùng năm bị phủ định để chọn người, vẫn cho chọn tiếp', async () => {
    const session = 'reject-pending-year';
    await dialogue(session, [wife, both]);
    const { body } = await ask('Không phải người sinh 1960', session);
    assert.equal(body.clarification?.options.length, 2);
    await dialogue(session, ['2', second]);
});

const father = ['Cha của Đinh Văn Nam là ai?', /Đinh Văn Lâm/];
const mother = /mẹ của Đinh Văn Nam là: Ngô Thị Hoa/;
for (const [i, reply] of ['Không, ý tôi là mẹ', 'Không phải cha mà là mẹ', 'Ý mình là mẹ'.normalize('NFD'), 'y toi la me'].entries()) {
    test('Sửa quan hệ: ' + reply, () => dialogue('correct-kin-' + i, father, [reply, mother]));
}

test('Sửa từng quan hệ nhiều chữ rồi tiếp tục hỏi về người mới', () =>
    dialogue('correct-grandparent', ['Ông nội của Đinh Văn Nam là ai?', /Đinh Văn Bình/],
        ['Không phải ông nội, mà là bà nội', /bà nội của Đinh Văn Nam là: Hoàng Thị Nga/],
        ['Chồng bà ấy là ai?', /chồng của Hoàng Thị Nga là: Đinh Văn Bình/]));

test('Đính chính quan hệ của chính người hỏi', () =>
    dialogue('correct-self', ['Cha của tôi là ai?', /Đinh Văn Hùng/], ['Ý tôi là mẹ', /mẹ của bạn là: Vũ Thị Thu/]));

test('Đổi quan hệ vẫn giữ đúng hồ sơ trùng tên vừa chọn', () =>
    dialogue('correct-kin-chosen', [wife, both], ['2', second], ['Ý mình là mẹ', /mẹ của Đinh Văn Hùng là: Lê Thị Cúc/]));

test('Đổi tên rồi đổi quan hệ trên đúng chủ thể mới', () =>
    dialogue('correct-person', father, ['Không phải Đinh Văn Nam mà là Đinh Văn Lâm', /cha của Đinh Văn Lâm là: Đinh Văn Bình/],
        ['Ý mình là mẹ', /mẹ của Đinh Văn Lâm là: Hoàng Thị Nga/]));

test('Đổi sang tên trùng phải hỏi chọn người', () =>
    dialogue('correct-duplicate', father, ['Ý tôi là Đinh Văn Hùng', both], ['2', /cha của Đinh Văn Hùng là: Đinh Văn Hòa/], ['Ý tôi là mẹ', /Lê Thị Cúc/]));

test('Đổi tên có dấu giữ nguyên câu hỏi ngày sinh', async () => {
    const check = async (text, expected) => assert.match((await ask(text, 'correct-nfd', 'accent')).body.answer, expected);
    await check('Trần Văn Hùng sinh năm nào?', /1958/);
    await check('Không phải Trần Văn Hùng, mà là Trần Văn Hưng'.normalize('NFD'), /Trần Văn Hưng sinh ngày 03.03.1930/);
});

test('Không đổi nhầm câu lệnh, chủ thể khác hoặc quan hệ không dấu mơ hồ', () => {
    const { correctQuestion } = require('../src/modules/chatbot/conversationCorrection');
    const memory = { lastQuestion: father[0], lastFocusText: 'Đinh Văn Nam' };
    for (const change of ['Không phải ông nội mà là mẹ', 'Không phải Đinh Văn Lâm mà là Đinh Văn Bình',
        'Ý tôi là người thứ hai', 'y toi la ba', 'Không phải Đinh Văn Nam']) {
        assert.equal(correctQuestion(change, memory), null);
    }
    assert.equal(correctQuestion('Ý tôi là mẹ', null), null);
    assert.equal(correctQuestion('Ý tôi là Đinh Văn Lâm', { ...memory, lastQuestion: 'Nhắc tôi sinh nhật Đinh Văn Nam' }), null);
});

test('Đổi quan hệ khi còn hai người trùng tên thì hỏi lại đúng quan hệ mới', () =>
    dialogue('pending-kin', [wife, both], ['Ý mình là mẹ', /Bạn muốn hỏi mẹ của người nào/], ['2', /Lê Thị Cúc/]));

test('Đổi tên trong lúc chọn, không giới hạn ở hai người trùng tên', () =>
    dialogue('pending-name', [wife, both], ['Ý tôi là Đinh Văn Lâm', /vợ của Đinh Văn Lâm là: Ngô Thị Hoa/]));

test('Tên mới có mặt trong mô tả cha mẹ không phải lựa chọn người con', () =>
    dialogue('pending-parent', [wife, both], ['Ý tôi là Đinh Văn Hòa', /vợ của Đinh Văn Hòa gồm: Trần Thị Lan, Lê Thị Cúc/]));

test('Hỏi lại sau khi phủ định vẫn phân biệt được hai người theo năm sinh', async () => {
    const session = 'pending-distinct';
    await dialogue(session, [wife, both]);
    const { body } = await ask('Không phải người thứ hai', session);
    assert.match(body.answer, /1\. Đinh Văn Hùng .*1960.*\n2\. Đinh Văn Hùng .*1965/);
});
