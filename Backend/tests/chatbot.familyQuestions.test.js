const test = require('node:test');
const assert = require('node:assert/strict');
const { ask, DATASETS } = require('../scripts/chatbot-e2e-check');
const { normalizeTypingDetailed } = require('../src/modules/chatbot/typingNormalizer');
const { parse } = require('../src/modules/chatbot/intentParserService');
const { rewriteEllipsis } = require('../src/modules/chatbot/conversationFlowService');
const { clarifyChild } = require('../src/modules/chatbot/childQuestions');
const { describeMarriages } = require('../src/modules/chatbot/descendantMarriages');

test('giữ nguyên tên trong câu không dấu trước khi có dữ liệu về thứ bậc', () => {
    for (const text of ['con cua chu nam la ai', 'toi goi vo cua chu nam la gi', 'chu nam cuoi nam nao', 'chu nam lam nghe gi']) {
        const normalized = normalizeTypingDetailed(text);
        assert.equal(normalized.text, text);
        assert.equal(normalized.kinOrder, null);
        assert.equal(normalized.possibleOrder.order.word, 'năm');
    }
    assert.equal(normalizeTypingDetailed('chú năm tên gì').kinOrder.word, 'năm');
    assert.equal(normalizeTypingDetailed('chu nam cua toi la ai').kinOrder.word, 'năm');
    assert.equal(normalizeTypingDetailed('chú Nam tên gì').possibleOrder, undefined);
});

test('họ Đinh có một Nam, câu ngày cưới và nghề không tự điền dữ liệu còn thiếu', async () => {
    const child = await ask('con cua chu nam la ai', 'child');
    assert.match(child.body.answer, /Đinh Văn Nam là: Đinh Văn An/);
    assert.match((await ask('chu nam cuoi nam nao', 'date')).body.answer, /chưa ghi ngày cưới của Đinh Văn Nam/);
    assert.match((await ask('chu nam lam nghe gi', 'job')).body.answer, /không có mục nghề nghiệp riêng.*Đinh Văn Nam/);
    assert.match((await ask('nghe nghiep cua chu nam la gi', 'career')).body.answer, /nghề nghiệp riêng.*Đinh Văn Nam/);
    assert.match((await ask('chu nam goi toi la gi', 'reverse')).body.answer, /gọi bạn là anh họ/);
});

test('thông tin cá nhân không dấu cũng chờ chọn tên, trả đúng ngày sinh', async () => {
    const result = await ask('chu nam sinh nam nao', 'dob', 'accent');
    assert.equal(result.body.needsClarification, true);
    assert.doesNotMatch(result.body.answer, /sinh ngày/);
    assert.match((await ask('2', 'dob', 'accent')).body.answer, /Trần Văn Nam sinh ngày 09\/09\/1963/);
});

test('hỏi lại Nam/Năm, chọn người rồi mới tra vợ của người đó', async () => {
    for (const [choice, expected] of [['1', /chưa tìm thấy vợ của Trần Thị Năm/], ['2', /Đỗ Thị Hóa là thím của bạn/]]) {
        const session = 'wife-' + choice;
        const question = await ask('toi goi vo cua chu nam la gi', session, 'accent');
        assert.equal(question.body.needsClarification, true);
        assert.deepEqual(question.body.candidates.map((item) => item.id), [5, 8]);
        const reply = await ask(choice, session, 'accent');
        assert.match(reply.body.answer, expected);
        assert.doesNotMatch(reply.body.answer, /0900000008|nam@example|đường Mẫu/);
    }
});

test('cả tên và thứ bậc đều khớp thì không tự chọn một người', async () => {
    const le = DATASETS.le;
    const people = le.people.map((row) => ({ ...row, clan_id: 814 }));
    Object.assign(people.find((row) => row.id === 15), { first_name: 'Nam', display_name: 'Lê Văn Nam' });
    DATASETS.nameAndOrder = {
        ...le, clanId: 814, clan: { ...le.clan, id: 814 }, people,
        families: le.families.map((row) => ({ ...row, clan_id: 814 })),
    };
    const question = await ask('con cua chu nam la ai', 'rank', 'nameAndOrder');
    assert.equal(question.body.needsClarification, true);
    assert.deepEqual(question.body.candidates.map((item) => item.id), [15, 6, 7]);
    assert.match((await ask('2', 'rank', 'nameAndOrder')).body.answer, /Lê Văn Sơn là: Lê Thị Chi/);
});

test('tách đúng tên cha mẹ và đuôi hỏi tên con, vẫn giữ cách hiểu mơ hồ của ba', () => {
    for (const message of ['Tên con của chú Nam là gì?', 'Con của chú Nam tên gì?', 'con cua chu nam ten la gi']) {
        const parsed = parse(message);
        assert.equal(parsed.intent, 'list_children');
        assert.match(parsed.entities.targetName.at(-1), /^nam$/i);
    }
    assert.equal(parse('Con đầu của ông Hòa tên là gì?').entities.targetName.at(-1), 'Hòa');
    assert.equal(parse('Con lớn nhà ông Bình tên gì?').entities.order, 'first');
    assert.equal(parse('Con gái ông Hòa tên là gì?').entities.childFilter, 'daughter');
    assert.equal(parse('con trai cua chu nam la ai').entities.childFilter, 'son');
    assert.equal(parse('bo me cua chu nam la ai').entities.parentType, 'both');
    assert.notEqual(parse('ba cua chu nam la ai').intent, 'find_parents');
});

test('câu hỏi hôn nhân của cháu đi qua đồ thị, câu về một người vẫn tra vợ chồng', () => {
    const parsed = parse('Cháu gái của bà Mai lấy chồng chưa?');
    assert.equal(parsed.intent, 'named_descendants');
    assert.equal(parsed.graphOnly, true);
    assert.equal(parsed.entities.personName, 'Mai');
    assert.equal(parsed.entities.gender, 2);
    assert.equal(parsed.entities.marriage, true);
    assert.equal(parse('chau trai cua toi co vo chua').entities.self, true);
    assert.equal(parse('Chị Linh đã kết hôn chưa?').intent, 'find_spouse');
    assert.equal(parse('Chú Lâm đã lập gia đình chưa?').intent, 'find_spouse');
    assert.equal(parse('Chú Nam đã có gia đình chưa?').intent, 'find_spouse');
    assert.equal(parse('Cháu gái của bà Mai là ai?').entities.marriage, undefined);
});

test('hôn nhân của các con theo giới tính, không coi ông nội là tên riêng', async () => {
    const result = await ask('Con trai ông Bình có vợ chưa?', 'sons');
    assert.match(result.body.answer, /Đinh Văn Lâm: đã kết hôn với Ngô Thị Hoa/);
    assert.match(result.body.answer, /Đinh Văn Phúc: gia phả chưa ghi nhận hôn nhân/);
    assert.notEqual(parse('Con trai của ông nội lấy vợ chưa?').intent, 'named_descendants');
});

test('chọn đúng bà Mai khi trùng tên, không biến thiếu dữ liệu thành độc thân', async () => {
    const question = await ask('Cháu gái của bà Mai lấy chồng chưa?', 'mai');
    assert.equal(question.body.needsClarification, true);
    assert.deepEqual(question.body.candidates.map((item) => item.id), [4, 23]);
    const reply = await ask('1', 'mai');
    assert.deepEqual(reply.body.people.map((item) => item.id), [11, 18]);
    assert.equal(reply.body.answer.match(/chưa ghi nhận hôn nhân/g).length, 2);
    assert.doesNotMatch(reply.body.answer, /độc thân|chưa lấy chồng/);
});

test('từng cháu đi với đúng bạn đời và không lộ quan hệ ẩn', async () => {
    const family = await ask('Cháu gái của ông Hưng lấy chồng chưa?', 'wives', 'inLaws');
    assert.match(family.body.answer, /Hằng .*kết hôn với Ngô Văn Bảo/);
    assert.match(family.body.answer, /Quý .*kết hôn với Hồ Văn Tín/);
    assert.deepEqual(family.body.people.map((item) => item.id), [40, 41, 31, 44]);
    const hidden = await ask('Cháu gái của cụ Cả lấy chồng chưa?', 'hidden', 'accentHidden');
    assert.doesNotMatch(JSON.stringify(hidden.body), /Mai Văn Kín/);
    assert.ok(!hidden.body.personIds.includes(41));
});

test('phân biệt hôn nhân đã kết thúc, ly thân, chung sống và thiếu thông tin', () => {
    const person = (id) => ({ id, display_name: 'Người ' + id });
    const graph = {
        people: new Map([2, 3, 4].map((id) => [id, person(id)])),
        adjacency: new Map([[1, [2, 3, 4].map((to) => ({ to, familyId: to, type: 'spouse' }))]]),
        families: new Map([
            [2, { union_type: 'marriage', relationship_status: 'divorced' }],
            [3, { union_type: 'marriage', relationship_status: 'separated' }],
            [4, { union_type: 'cohabitation' }],
        ]),
    };
    const descendants = [person(1), person(5)];
    const result = describeMarriages(graph, person(6), 'cháu gái', descendants, descendants.map(({ id }) => ({ id, label: 'cháu nội' })));
    assert.match(result.answer, /Người 2 \(đã ly hôn\).*Người 3 \(đã ly thân\).*chung sống với Người 4/);
    assert.match(result.answer, /Người 5 .*chưa ghi nhận hôn nhân/);
    assert.doesNotMatch(result.answer, /kết hôn với Người 4/);
});

test('con lớn và con út dùng đúng người vừa nhắc kể cả khi trùng tên', async () => {
    await ask('Bố tôi là ai?', 'father');
    const eldest = await ask('Con lớn tên gì', 'father');
    assert.equal(eldest.body.subjectPerson.id, 10);
    assert.equal(eldest.body.people[0].id, 101);
    assert.match((await ask('con ut ten gi', 'father')).body.answer, /Đinh Thị Linh/);
    assert.equal(rewriteEllipsis('Con lớn của chú Nam tên gì?', { lastSubject: { id: 10, name: 'Hùng' } }), null);
});

test('không có người gốc hoặc vừa nhắc nhiều người thì hỏi lại', async () => {
    assert.equal((await ask('Con lớn tên gì?', 'empty')).body.needsClarification, true);
    await ask('Đinh Văn Bình là ai?', 'several');
    await ask('Đinh Văn Hùng là ai?', 'several');
    assert.match((await ask('Con lớn tên gì?', 'several')).body.answer, /con lớn của ai/);
});

test('con đầu và con dâu phải hỏi lại khi gõ không dấu, giữ đúng người sau khi chọn', async () => {
    assert.equal(clarifyChild('Con đầu của ông Bình là ai?'), null);
    assert.equal(clarifyChild('Con dâu của ông Bình là ai?'), null);
    assert.equal(clarifyChild('con dau cua ong binh').needsClarification, true);
    const first = await ask('con dau cua ong binh la ai', 'dau');
    assert.equal(first.body.clarification.kind, 'ambiguous_term');
    assert.match((await ask('2', 'dau')).body.answer, /con dâu của Đinh Văn Bình là: Ngô Thị Hoa/);
});

test('giữ câu hỏi năm sinh khi chọn giữa con đầu và con dâu', async () => {
    for (const [choice, expected] of [['1', /Đinh Văn Lâm sinh ngày 07\/07\/1970/], ['2', /Ngô Thị Hoa sinh ngày 14\/02\/1972/]]) {
        const session = 'birth-' + choice;
        const first = await ask('con dau cua ong binh sinh nam nao', session);
        assert.equal(first.body.needsClarification, true);
        assert.doesNotMatch(first.body.answer, /1970|1972/);
        assert.match((await ask(choice, session)).body.answer, expected);
    }
});
