// Không ai khớp đúng tên, chỉ có người gần giống: trợ lý nói rõ và hỏi "có phải bạn hỏi ...?", không tự nhận là người đó.
const test = require('node:test');
const assert = require('node:assert/strict');
const { ask } = require('../scripts/chatbot-e2e-check');
const { fitsTypedName, runWithQuestion } = require('../src/modules/chatbot/text/nameMatch');

const NEAR = /^Không thấy ai tên "Đỗ Thị Hóa" trong gia phả\. Có phải bạn hỏi (?:.+ )?Ngô Thị Hoa/;

test('mọi loại câu hỏi về "Đỗ Thị Hóa" đều hỏi lại, kèm nút chọn Ngô Thị Hoa', async () => {
    const questions = [
        'Đỗ Thị Hóa là ai?', 'Đỗ Thị Hóa sinh năm nào?', 'Đỗ Thị Hóa mất năm nào?', 'Đỗ Thị Hóa là gì của tôi?',
        'Tôi gọi Đỗ Thị Hóa là gì?', 'Đỗ Thị Hóa gọi tôi là gì?', 'Con của Đỗ Thị Hóa là ai?', 'Đỗ Thị Hóa có mấy con?',
        'Chồng của Đỗ Thị Hóa là ai?', 'Đỗ Thị Hóa đời thứ mấy?', 'Giỗ Đỗ Thị Hóa ngày nào?', 'Chắt của Đỗ Thị Hóa gồm những ai?',
        'Đỗ Thị Hóa và Đinh Văn Nam là gì của nhau?', 'Đỗ Thị Hóa tuổi con gì?', 'Nhà Đỗ Thị Hóa có mấy người?',
        'Có ai tên Đỗ Thị Hóa trong họ không?', 'Lên kế hoạch giỗ Đỗ Thị Hóa', 'Nhắc tôi giỗ Đỗ Thị Hóa',
        'Tổ tiên của Đỗ Thị Hóa gồm những ai?', 'Tôi có họ hàng với Đỗ Thị Hóa không?',
    ];
    for (const [index, question] of questions.entries()) {
        const { body } = await ask(question, `near-${index}`);
        assert.match(body.answer, NEAR, question);
        assert.equal(body.needsClarification, true, question);
        assert.deepEqual(body.candidates.map((item) => item.id), [20], question);
        assert.deepEqual(body.clarification.options.map((item) => item.label), ['Ngô Thị Hoa'], question);
    }
});

test('trả lời "đúng", "1" hoặc gõ tên thì trả lời câu gốc về người đó', async () => {
    for (const [index, reply] of ['đúng', 'Đúng rồi', 'dung roi', 'phải', 'ừ', '1', 'Ngô Thị Hoa'].entries()) {
        const session = `near-yes-${index}`;
        await ask('Con của Đỗ Thị Hóa là ai?', session);
        const { body } = await ask(reply, session);
        assert.match(body.answer, /Ngô Thị Hoa là: Đinh Văn Nam/, reply);
    }
    await ask('Có ai tên Đỗ Thị Hóa trong họ không?', 'near-exists');
    assert.match((await ask('đúng', 'near-exists')).body.answer, /^Có\. Ngô Thị Hoa có trong gia phả/);
});

test('trả lời "không" thì không nhận người đó', async () => {
    await ask('Đỗ Thị Hóa là ai?', 'near-no');
    assert.doesNotMatch((await ask('không phải', 'near-no')).body.answer, /Ngô Thị Hoa: đời/);
});

test('không ai gần giống thì báo không tìm thấy, không kê người cùng họ khác tên', async () => {
    const { body } = await ask('Đinh Văn Toàn là gì của tôi?', 'near-none');
    assert.match(body.answer, /chưa tìm thấy/);
    assert.doesNotMatch(body.answer, /Đinh Văn (?!Toàn)/);
});

test('gõ đúng tên, thiếu họ, không dấu hay kiểu đặt dấu cũ vẫn trả lời thẳng', async () => {
    for (const question of ['Ngô Thị Hoa là ai?', 'Thị Hoa là ai?', 'ngo thi hoa la ai', 'Bà Ngô Thị Hoa là ai?']) {
        assert.match((await ask(question, `near-ok-${question}`)).body.answer, /^Ngô Thị Hoa: đời thứ 3/, question);
    }
    assert.match((await ask('Đinh Văn Hoà là gì của tôi?', 'near-ok-hoa')).body.answer, /ông nội/);
});

test('fitsTypedName: tên chính đúng từng dấu, họ và đệm được sai thanh hoặc thiếu dấu', () => {
    const fits = (question, typed, name) => runWithQuestion(question, () => fitsTypedName(typed, [name]));
    assert.equal(fits('Đổ Thị Hoa là ai', 'Đổ Thị Hoa', 'Đỗ Thị Hoa'), true);
    assert.equal(fits('Dinh Văn Hòa là ai', 'Dinh Văn Hòa', 'Đinh Văn Hòa'), true);
    assert.equal(fits('Dinh Van Hung là gì của tôi', 'Dinh Van Hung', 'Đinh Văn Hùng'), true, 'tên gõ trọn không dấu');
    assert.equal(fits('Đinh Văn Hóa là ai', 'Đinh Văn Hóa', 'Đinh Văn Hòa'), false);
    assert.equal(fits('Đỗ Thị Hoa là ai', 'Đỗ Thị Hoa', 'Ngô Thị Hoa'), false);
    assert.equal(fits('do thi hoa la ai', 'do thi hoa', 'Ngô Thị Hoa'), false);
    assert.equal(fits('hoa la ai', 'hoa', 'Ngô Thị Hòa'), true);
    assert.equal(fits('An là ai vậy ạ', 'An', 'Đinh Thị Lan'), false);
});
