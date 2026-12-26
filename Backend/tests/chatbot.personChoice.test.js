// "X là ai?" khớp nhiều người: hỏi lại kèm candidates phân biệt được từng người; chọn xong trả lời đúng câu gốc.
const test = require('node:test');
const assert = require('node:assert/strict');
const { ask } = require('../scripts/chatbot-e2e-check.js');
const { distinctBriefs } = require('../src/modules/chatbot/personInfoTarget');

test('trùng hệt họ tên: candidates có đời, năm sinh, cha mẹ; trả lời "2" hoặc năm sinh thì ra đúng người', async () => {
    const { body } = await ask('Đinh Văn Hùng là ai?', 'choice-1');
    assert.equal(body.needsClarification, true);
    assert.equal(body.intent, 'person_info');
    assert.deepEqual(body.candidates.map(({ id, name, generation, birthYear }) => ({ id, name, generation, birthYear })), [
        { id: 10, name: 'Đinh Văn Hùng', generation: 3, birthYear: 1960 }, { id: 12, name: 'Đinh Văn Hùng', generation: 3, birthYear: 1965 },
    ]);
    assert.match(body.candidates[0].description, /sinh 1960, con của Đinh Văn Hòa và Trần Thị Lan/);
    assert.match(body.candidates[1].description, /sinh 1965, con của Đinh Văn Hòa và Lê Thị Cúc/);
    assert.equal(body.persistChoice, undefined, 'cờ nội bộ không gửi ra ngoài');
    assert.match((await ask('2', 'choice-1')).body.answer, /^Đinh Văn Hùng: .*Lê Thị Cúc/);
    assert.match((await ask('Đinh Văn Hùng là ai?', 'choice-1')).body.answer, /Có 2 người khớp/, 'hỏi lại từ đầu thì vẫn kể đủ hai người');
    assert.match((await ask('sinh 1960', 'choice-1')).body.answer, /^Đinh Văn Hùng: .*Trần Thị Lan/);
});

test('sau khi chọn, "ông ấy" là đúng người đã chọn dù trùng tên', async () => {
    await ask('Đinh Văn Hùng là ai?', 'choice-2');
    await ask('2', 'choice-2');
    assert.match((await ask('Mẹ ông ấy là ai?', 'choice-2')).body.answer, /mẹ của Đinh Văn Hùng là: Lê Thị Cúc/);
    assert.match((await ask('Ông ấy là gì của tôi?', 'choice-2')).body.answer, /là chú của bạn/);
});

test('hỏi một mục cụ thể: vài người thì trả lời từng người, nhiều người thì hỏi lại', async () => {
    const few = (await ask('Đinh Văn Hùng sinh năm nào?', 'choice-3')).body;
    assert.match(few.answer, /^Có 2 người khớp:\n1\. .*20\/10\/1960\.\n2\. .*08\/08\/1965\.$/);
    assert.ok(!few.needsClarification);
    const many = (await ask('Trần Văn sinh năm nào?', 'choice-4', 'profile')).body;
    assert.equal(many.candidates.length, 5, 'trước đây chỉ kể 3 trong 5 người');
    assert.match((await ask('3', 'choice-4', 'profile')).body.answer, /Trần Văn Đạt sinh năm 1988/);
});

test('người bị ẩn và thông tin liên hệ không có trong lựa chọn của thành viên thường', async () => {
    const { body } = await ask('Lê Thị là ai?', 'choice-5', 'profile');
    assert.match(body.answer, /chưa tìm thấy/);
    assert.doesNotMatch(JSON.stringify(body), /Kín|1960|phone|address/);
});

test('distinctBriefs: mô tả trùng nhau thì thêm vợ/chồng, con, cuối cùng là số hồ sơ', () => {
    const twin = (id) => ({ id, display_name: 'Lê Văn An', gender: 1, generation: 5 });
    const wife = { id: 9, display_name: 'Võ Thị Bưởi', gender: 2 };
    const people = [twin(1), twin(2), twin(3)];
    const graph = { people: new Map([...people, wife].map((item) => [item.id, item])), adjacency: new Map([[1, [{ type: 'spouse', to: 9 }]]]) };
    assert.deepEqual(distinctBriefs(people, graph), ['Lê Văn An (đời 5), vợ: Võ Thị Bưởi', 'Lê Văn An (đời 5), hồ sơ số 2', 'Lê Văn An (đời 5), hồ sơ số 3']);
});
