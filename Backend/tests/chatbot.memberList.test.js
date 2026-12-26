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
