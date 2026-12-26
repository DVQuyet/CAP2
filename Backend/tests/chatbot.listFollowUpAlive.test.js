// Câu nối lọc danh sách vừa kể theo còn sống / đã mất: "Trong số đó ai còn sống?", "Những ai đã mất?".
const test = require('node:test');
const assert = require('node:assert');
const { listStatusQuestion, describeListStatus, listToRemember, LIST_STATUS_INTENT } = require('../src/modules/chatbot/listFollowUp');

const people = new Map([
    [3, { id: 3, display_name: 'Đinh Văn Hòa', is_living: 0 }],
    [4, { id: 4, display_name: 'Đinh Thị Mai', is_living: 1 }],
    [5, { id: 5, display_name: 'Đinh Văn Bình', is_living: 1 }],
    [6, { id: 6, display_name: 'Đinh Thị Sen', is_living: null }],
]);
const lookup = (id) => people.get(Number(id)) || null;
const listed = [3, 4, 5, 6].map((id) => ({ id, name: people.get(id).display_name }));
const memory = { lastList: { people: listed, byBirth: true }, lastAnswerPeople: listed, lastQuestion: 'Đinh Công Thành có mấy con?' };
const answer = (message, from = memory) => {
    const question = listStatusQuestion(message, from);
    return question && describeListStatus(question, lookup);
};

test('nhận các cách hỏi còn sống / đã mất trên danh sách vừa kể', () => {
    for (const message of ['Trong số đó ai còn sống?', 'Ai còn sống trong số đó?', 'Thế trong số họ những ai còn sống', 'trong so do ai con song']) {
        assert.strictEqual(listStatusQuestion(message, memory)?.status, 'living', message);
    }
    for (const message of ['Trong số đó ai đã mất?', 'Những ai đã mất?', 'Người nào đã qua đời trong số đó?']) {
        assert.strictEqual(listStatusQuestion(message, memory)?.status, 'deceased', message);
    }
    assert.strictEqual(listStatusQuestion('Trong số đó ai là con nuôi?', memory), null);
    assert.strictEqual(listStatusQuestion('Đinh Văn Hòa còn sống không?', memory), null);
});

test('lọc đúng danh sách đã nhớ; người chưa rõ nêu riêng, không tính là đã mất', () => {
    const living = answer('Trong số đó ai còn sống?');
    assert.strictEqual(living.intent, LIST_STATUS_INTENT);
    assert.deepStrictEqual(living.people.map((person) => person.id), [4, 5]);
    assert.match(living.answer, /trong 4 người vừa kể có 2 người còn sống: Đinh Thị Mai, Đinh Văn Bình\. Chưa rõ còn sống hay đã mất: Đinh Thị Sen\./);
    const dead = answer('Trong số đó ai đã mất?');
    assert.deepStrictEqual(dead.people.map((person) => person.id), [3]);
    assert.match(dead.answer, /có 1 người đã mất: Đinh Văn Hòa\./);
    assert.match(dead.answer, /Chưa rõ còn sống hay đã mất: Đinh Thị Sen/);
});

test('không có danh sách ở lượt trước thì giữ hành vi cũ', () => {
    assert.strictEqual(listStatusQuestion('Trong số đó ai còn sống?', {}), null);
    assert.strictEqual(listStatusQuestion('Trong số đó ai còn sống?', { lastList: { people: [listed[0]] } }), null);
    const stale = { ...memory, lastAnswerPeople: [{ id: 99, name: 'Người Khác' }], lastQuestion: 'Người Khác là ai?' };
    assert.strictEqual(listStatusQuestion('Những ai đã mất?', stale), null, 'danh sách cũ, câu không nói "trong số đó": hỏi cả gia phả');
    assert.strictEqual(listStatusQuestion('Trong số đó ai đã mất?', stale)?.status, 'deceased');
});

test('câu không nói "trong số đó" mà danh sách không có ai khớp: để luồng thường trả lời', () => {
    const alive = [4, 5].map((id) => ({ id, name: people.get(id).display_name }));
    const allAlive = { lastList: { people: alive }, lastAnswerPeople: alive };
    assert.strictEqual(answer('Những ai đã mất?', allAlive), null);
    assert.match(answer('Trong số đó ai đã mất?', allAlive).answer, /trong 2 người vừa kể, gia phả chưa ghi ai đã mất/);
    assert.match(answer('Trong số đó ai còn sống?', allAlive).answer, /cả 2 người vừa kể đều còn sống: Đinh Thị Mai, Đinh Văn Bình/);
});

test('người nay không còn thấy được thì không kể; câu lọc không ghi đè danh sách đã nhớ', () => {
    const hidden = (id) => (Number(id) === 3 ? null : lookup(id));
    const result = describeListStatus(listStatusQuestion('Trong số đó ai đã mất?', memory), hidden);
    assert.match(result.answer, /trong 3 người vừa kể, gia phả chưa ghi ai đã mất/);
    assert.deepStrictEqual(listToRemember(LIST_STATUS_INTENT, {}, listed.slice(1, 3)), {});
});
