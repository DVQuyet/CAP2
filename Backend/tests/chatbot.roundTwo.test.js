// Lượt 26/12/2026 tối (trợ lý đợt 2): câu nối vào danh sách, đại từ nói gộp, câu ngoài phạm vi, thứ tự con của nhiều đời vợ,
// giỗ theo năm được hỏi. Hàm thuần, không cần DB.
const test = require('node:test');
const assert = require('node:assert/strict');
const { listFollowUp, listToRemember } = require('../src/modules/chatbot/listFollowUp');
const { findPronoun, rewritePronoun } = require('../src/modules/chatbot/conversationPronouns');
const { rewriteEllipsis } = require('../src/modules/chatbot/conversationFlowService');
const { orderedChildrenOf } = require('../src/modules/chatbot/childOrder');
const { anniversaryAnswerFor } = require('../src/modules/chatbot/anniversaryDates');
const { normalizeTypingDetailed } = require('../src/modules/chatbot/typingNormalizer');
const intentParser = require('../src/modules/chatbot/intentParserService');

const memory = {
    lastList: { people: [{ id: 1, name: 'Phan Văn Nghĩa' }, { id: 2, name: 'Phan Thị Nhung' }], byBirth: true },
    lastQuestion: 'Phan Văn Nghĩa sinh năm nào?', lastFocusText: 'Phan Văn Nghĩa', lastSubject: { id: 1, name: 'Phan Văn Nghĩa' },
};

test('câu chỉ vào danh sách vừa trả lời', () => {
    assert.equal(listFollowUp('Người con cả sinh năm nào?', memory).message, 'Phan Văn Nghĩa sinh năm nào');
    assert.equal(listFollowUp('Thế người thứ hai thì sao?', memory).message, 'Phan Thị Nhung sinh năm nào?');
    assert.equal(listFollowUp('Người thứ năm thì sao?', memory), null, 'danh sách không có người thứ năm');
    assert.equal(listFollowUp('Anh hai sinh năm nào?', memory), null, '"anh hai" là cách gọi họ hàng');
    const unordered = { ...memory, lastList: { ...memory.lastList, byBirth: false } };
    assert.equal(listFollowUp('Người con cả sinh năm nào?', unordered), null, 'danh sách không xếp theo tuổi thì không đoán con cả');
    assert.equal(listFollowUp('Ai là con nuôi trong số đó?', { ...memory, lastFocusText: 'Phan Văn Quang' }).message, 'con nuôi của Phan Văn Quang là ai?');
    assert.deepEqual(listToRemember('list_children', {}, [{ id: 1 }]), {}, 'một người thì giữ danh sách cũ');
});

test('đại từ nói gộp "ổng", "bả", "nó"; chữ gần giống không bị nhận nhầm', () => {
    assert.equal(findPronoun('Vợ ổng tên gì?').gender, 'male');
    assert.equal(findPronoun('Bả sinh năm mấy?').gender, 'female');
    assert.equal(findPronoun('bả nội tôi là ai'), null, '"bả nội" là gõ sai của "bà nội"');
    assert.equal(findPronoun('Nó sinh năm nào?').text, 'Nó');
    assert.equal(findPronoun('Cây này nó có mấy đời?'), null);
});

test('"anh ấy" sau câu hỏi con là người con, không phải người cha', () => {
    const people = new Map([[1, { id: 1, gender: 1, generation: 2 }], [2, { id: 2, gender: 1, generation: 3 }]]);
    const asked = { lastSubject: { id: 1, name: 'Đinh Văn Bình' }, lastAnswerPeople: [{ id: 2, name: 'Đinh Văn Phúc' }] };
    const lookup = (id) => people.get(Number(id));
    assert.equal(rewritePronoun('Anh ấy sinh năm nào?', asked, lookup).person.id, 2);
    assert.equal(rewritePronoun('Ông ấy sinh năm nào?', asked, lookup).person.id, 1);
});

test('hai vợ chồng, "còn em gái ông Sang"', () => {
    assert.equal(rewriteEllipsis('Hai người đó có mấy con?', memory).message, 'Phan Văn Nghĩa có mấy con?');
    assert.equal(rewriteEllipsis('Còn em gái ông Sang?', memory).message, 'em gái ông Sang là ai?');
    assert.equal(rewriteEllipsis('Còn sống không?', memory), null);
});

test('câu ngoài phạm vi; câu còn dính dữ liệu dòng họ thì không từ chối', () => {
    for (const text of ['Mật khẩu của chú Dần là gì?', 'Phan Văn Quang có bồ nhí không?', 'Chiều nay có mưa không?', 'Tổng thống Mỹ là ai?']) {
        assert.equal(intentParser.parse(text).intent, 'out_of_scope', text);
    }
    for (const text of ['Lịch thể thao của dòng họ khi nào?', 'Giỗ ông nội ngày nào?', 'Con riêng của vợ tôi là ai?']) {
        assert.notEqual(intentParser.parse(text).intent, 'out_of_scope', text);
    }
});

test('con của hai đời vợ xếp theo ngày sinh; "con thứ" chỉ so trong một gia đình', () => {
    const person = (id, birth) => [id, { id, birth_date: birth }];
    const graph = (births) => ({
        people: new Map(births.map((birth, index) => person(index + 10, birth))),
        families: new Map([[2, { id: 2, father_id: 1, wife_rank: 2 }], [1, { id: 1, father_id: 1, wife_rank: 1 }]]),
        childrenByFamily: new Map([
            [1, [{ person_id: 10, sort_order: 1 }, { person_id: 11, sort_order: 2 }]],
            [2, [{ person_id: 12, sort_order: 1 }]],
        ]),
    });
    const ids = (births) => orderedChildrenOf(graph(births), 1).map((item) => item.person.id);
    assert.deepEqual(ids(['1915-01-01', '1926-01-01', '1932-01-01']), [10, 11, 12]);
    assert.deepEqual(ids(['1915-01-01', '1926-01-01', '1920-01-01']), [10, 12, 11]);
    assert.deepEqual(ids(['1915-01-01', '1926-01-01', null]), [10, 11, 12], 'thiếu ngày sinh: con vợ cả trước');
});

test('hỏi giỗ "năm nay" khi giỗ năm nay đã qua', () => {
    const now = new Date('2026-10-15T03:00:00Z');
    const person = { display_name: 'Phan Văn Lộc', is_living: 0, death_anniversary_lunar: '03-08' };
    assert.match(anniversaryAnswerFor(person, { year: 'this', now }), /14\/04\/2027 dương lịch\. Giỗ năm nay đã qua: 24\/04\/2026 dương lịch\.$/);
    assert.doesNotMatch(anniversaryAnswerFor(person, { now }), /2026/);
    assert.equal(intentParser.parse('Giỗ ông Sang năm nay là ngày nào?').entities.year, 'this', '"Sang năm" trong tên không thành năm sau');
});

test('gõ sai: "già" giữ nguyên, "già phả" là gia phả, "đời thứ sáu" thành số', () => {
    const typed = (text) => normalizeTypingDetailed(text).text;
    assert.equal(typed('Ai già nhất họ'), 'Ai già nhất họ');
    assert.equal(typed('xem già phả'), 'xem gia phả');
    assert.equal(typed('đời thứ sáu có ai'), 'đời thứ 6 có ai');
    assert.equal(typed('Ông Xã Hùng là ai'), 'Ông Xã Hùng là ai');
});
