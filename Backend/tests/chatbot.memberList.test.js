// Danh sách theo quê quán, con nuôi, thọ nhất, chưa ghi vợ/chồng.
const test = require('node:test');
const assert = require('node:assert');
const parser = require('../src/modules/chatbot/intentParserService');
const { describeMemberList } = require('../src/modules/chatbot/memberListHandler');

test('nhận đúng loại danh sách; câu hỏi quê của một người giữ nguyên', () => {
    const kinds = [
        ['Trong họ có ai quê Hà Tĩnh?', 'hometown'],
        ['Ai là con nuôi trong họ?', 'adopted'],
        ['Ai thọ nhất?', 'longevity'],
        ['Người thọ nhất dòng họ là ai?', 'longevity'],
        ['nguoi song tho nhat trong ho la ai', 'longevity'],
        ['Trong họ ai chưa có vợ?', 'unmarried'],
    ];
    for (const [question, kind] of kinds) assert.strictEqual(parser.parse(question).entities.kind, kind, question);
    assert.strictEqual(parser.parse('Ai chưa có chồng?').entities.gender, 2);
    for (const question of ['Chú Nam quê ở đâu?', 'Cô tôi lấy chồng chưa?', 'Đinh Văn Phúc là con nuôi của ai?']) {
        assert.notStrictEqual(parser.parse(question).intent, 'member_list', question);
    }
});

test('trả lời từ đồ thị', () => {
    const person = (id, display_name, gender, year, extra = {}) => ({ id, display_name, gender, birth_date: `${year}-01-01`, is_living: 1, ...extra });
    const people = new Map([
        person(1, 'Cụ', 1, 1900, { is_living: 0, death_date: '1990-01-01', hometown: 'Yên Lạc, Hà Tĩnh' }),
        person(2, 'Cha', 1, 1960), person(3, 'Mẹ', 2, 1962), person(4, 'Con nuôi', 1, 1990), person(5, 'Bé', 2, 2020),
    ].map((p) => [p.id, p]));
    const graph = { people, families: new Map([[1, { father_id: 2, mother_id: 3 }]]), childrenByFamily: new Map([[1, [{ person_id: 4, child_type: 'adopted' }, { person_id: 5 }]]]) };
    const ask = (entities) => describeMemberList(graph, entities, 2026).answer;
    assert.match(ask({ kind: 'hometown', place: 'hà tĩnh' }), /1 người.*Cụ \(1900\)/);
    assert.match(ask({ kind: 'adopted' }), /Con nuôi \(1990\)/);
    assert.match(ask({ kind: 'longevity' }), /thọ nhất là Cụ \(1900\), 90 tuổi.*Cha \(1960\), 66 tuổi/);
    assert.match(ask({ kind: 'unmarried', gender: null }), /1 người từ 18 tuổi còn sống: Con nuôi/);
});

test('chưa có con, không có con trai, có con nuôi: con riêng của vợ/chồng không tính, thành viên thường được báo phạm vi', () => {
    const questions = [['Ai chưa có con?', null], ['ai khong co con trai', 1], ['Trong họ ai chưa có con gái', 2]];
    for (const [question, gender] of questions) assert.deepStrictEqual(parser.parse(question).entities, { kind: 'childless', gender }, question);
    assert.strictEqual(parser.parse('Ai có con nuôi?').entities.kind, 'adoptive_parents');
    for (const question of ['Chú Nam chưa có con à?', 'Con của ai không có con trai?']) assert.notStrictEqual(parser.parse(question).entities.kind, 'childless', question);

    const person = (id, display_name, gender, year) => [id, { id, display_name, gender, birth_date: `${year}-01-01`, is_living: 1 }];
    const graph = {
        tier: 'all',
        people: new Map([person(1, 'Cha', 1, 1960), person(2, 'Mẹ', 2, 1962), person(3, 'Con gái', 2, 1990), person(4, 'Dượng', 1, 1970), person(5, 'Dì', 2, 1972), person(6, 'Con riêng', 1, 2015)]),
        families: new Map([[1, { father_id: 1, mother_id: 2 }], [2, { father_id: 4, mother_id: null }], [3, { father_id: null, mother_id: 5 }]]),
        childrenByFamily: new Map([[1, [{ person_id: 3, child_type: 'adopted' }]], [2, [{ person_id: 6, child_type: 'step' }]], [3, [{ person_id: 6 }]]]),
    };
    const ask = (entities, tier = 'all') => describeMemberList({ ...graph, tier }, entities, 2026).answer;
    assert.strictEqual(ask({ kind: 'childless', gender: null }), 'Gia phả chưa ghi con của 2 người từ 18 tuổi còn sống: Dượng (1970), Con gái (1990).');
    assert.match(ask({ kind: 'childless', gender: 1 }), /^Có 2 người .*chưa ghi con trai: Cha \(1960\), Mẹ \(1962\)\. Ngoài ra 2 người/);
    assert.match(ask({ kind: 'childless', gender: null }, 'public'), /Chỉ tính phần cây bạn được xem/);
    assert.match(ask({ kind: 'adoptive_parents' }), /2 người có con nuôi: Cha \(1960\), Mẹ \(1962\)/);
});
