// Cách hỏi quan hệ tự nhiên: parser rephrase, kinFacts, branch, kinGroup, assumedKin và câu trả lời trên họ mẫu.
process.env.GROQ_API_KEY = '';
const test = require('node:test');
const assert = require('node:assert/strict');
const parser = require('../src/modules/chatbot/intentParserService');
const { rephrase } = require('../src/modules/chatbot/intents/rephrase');
const { splitShort } = require('../src/modules/chatbot/intents/kinOfNameText');
const engine = require('../src/modules/chatbot/relationshipEngine');
const { handleBranch } = require('../src/modules/chatbot/branchHandler');
const { ask, DATASETS } = require('../scripts/chatbot-e2e-check');

test('rephrase đổi cách nói về dạng quen thuộc, giữ tên; câu khác giữ nguyên', () => {
    const same = [
        ['Tôi phải xưng hô với Khôi thế nào?', 'tôi gọi Khôi là gì'],
        ['toi nen goi chu nam la gi', 'toi goi chu nam la gi'],
        ['Bà Năm là ai của tôi?', 'Bà Năm là gì của tôi'],
        ['Bia mộ khắc tuổi của ông nội là bao nhiêu?', 'ông nội thọ bao nhiêu tuổi'],
    ];
    for (const [question, expected] of same) assert.equal(rephrase(question), expected);
    for (const question of ['Ngày giỗ ông nội với bà nội là gì', 'Trần Văn Nam là anh hay em của tôi']) assert.equal(rephrase(question), question);
});

test('splitShort chỉ tách khi vế sau là tên người', () => {
    assert.deepEqual({ ...splitShort('vợ chú Nam') }, { relation: 'vợ', owner: 'chú Nam' });
    for (const text of ['vợ chú tôi', 'vợ của chú Nam', 'chú Nam']) assert.equal(splitShort(text), null, text);
});

test('parser nhận đúng ý định mới, không nhận nhầm câu gần giống', () => {
    const cases = [
        ['Tôi và chú Nam cách nhau mấy đời?', 'kin_facts', 'distance'],
        ['Tôi với Khôi ai vai trên?', 'kin_facts', 'seniority'],
        ['Dì Thủy thuộc bên nào?', 'kin_facts', 'side'],
        ['Tôi thuộc chi nào?', 'clan_branch', 'person'],
        ['Dòng họ gồm những chi nào?', 'clan_branch', 'list'],
        ['Ai là trưởng chi?', 'clan_branch', 'leader'],
        ['Trưởng chi 2 là ai?', 'clan_branch', 'leader'],
        ['Thông gia của ông Hưng là ai?', 'kin_group', 'in_laws'],
        ['Cháu đích tôn của ông Hưng là ai?', 'kin_group', 'heir'],
        ['Những ai gọi tôi bằng anh?', 'kin_group', 'callers'],
        ['Ông Bình là em của ai?', 'kin_group', 'role_of'],
    ];
    for (const [question, intent, mode] of cases) {
        const parsed = parser.parse(question);
        assert.deepEqual([parsed.intent, parsed.entities.mode], [intent, mode], question);
    }
    assert.equal(parser.parse('Con tôi gọi chú Nam là gì?').intent, 'assumed_kin');
    const others = ['Nhà thờ họ ở đâu?', 'Dòng họ có mấy chi?', 'Tôi gọi chú Nam là gì?', 'Đích tôn là gì?', 'Tôi cách cụ tổ mấy đời?', 'Nhà tôi có mấy chị em?'];
    for (const question of others) {
        assert.ok(!['kin_facts', 'clan_branch', 'kin_group', 'assumed_kin'].includes(parser.parse(question).intent), question);
    }
    assert.equal(parser.parse('Dòng họ có mấy chi?').entities.metric, 'branch_count');
});

test('chi/nhánh đã ghi trong hồ sơ: liệt kê, người thuộc chi, chi gồm ai', async (t) => {
    const person = (id, name, branch) => [id, { id, display_name: name, branch, is_living: 1 }];
    const graph = { people: new Map([person(1, 'Trần Văn An', 'Trưởng'), person(2, 'Trần Văn Bảo', '2'), person(3, 'Trần Văn Chi', '2'), person(4, 'Trần Văn Dũng', null)]) };
    t.mock.method(engine, 'loadClanGraph', async () => graph);
    const answer = async (entities) => (await handleBranch({ parsed: { intent: 'clan_branch', entities, confidence: 0.8 }, clanId: 1, currentMemberId: 1 })).answer;
    assert.match(await answer({ mode: 'list' }), /2 chi\/nhánh: chi 2 \(2 người\), chi Trưởng \(1 người\)/);
    assert.match(await answer({ mode: 'members', branch: 'trưởng' }), /Trần Văn An/);
    assert.match(await answer({ mode: 'members', branch: '9' }), /chưa ghi ai thuộc chi 9/);
});

test('"con tôi gọi X": tính trên bản sao, không để lại người tạm trong đồ thị đệm', async () => {
    const clanId = DATASETS.accent.clanId;
    const { body } = await ask('Con tôi gọi cậu Cường là gì?', 'kin-ask-1', 'accent');
    assert.match(body.answer, /con bạn gọi Phạm Văn Cường là ông cậu.*chưa ghi con của bạn/);
    const graph = await engine.loadClanGraph(clanId);
    assert.equal(graph.people.size, DATASETS.accent.people.length);
    assert.ok(![...graph.people.keys()].some((id) => id > 1e9));
});
