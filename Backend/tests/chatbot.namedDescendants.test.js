// Con cháu theo độ sâu của người có tên (L15): parser intents/namedDescendants.js (cả hai chế độ cờ) và handler.
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseNamedDescendants } = require('../src/modules/chatbot/intents/namedDescendants');
const intentParser = require('../src/modules/chatbot/intentParserService');
const relationshipEngine = require('../src/modules/chatbot/relationshipEngine');
const memberSearch = require('../src/modules/chatbot/memberSearchService');
const { handleNamedDescendants } = require('../src/modules/chatbot/namedDescendantsHandler');

test('chắt, cháu, con của người có tên: tách tên và chuỗi đi xuống', () => {
    const result = parseNamedDescendants('Chắt của cụ Đinh Công Thành gồm những ai?');
    assert.equal(result.intent, 'named_descendants');
    assert.equal(result.entities.personName, 'Đinh Công Thành');
    assert.deepEqual(result.entities.terms, ['chắt']);
    assert.deepEqual(result.entities.chain, ['child', 'child', 'child']);
    assert.equal(parseNamedDescendants('chắt của cụ Thành').entities.personName, 'Thành', 'bỏ danh xưng "cụ"');
    assert.deepEqual(parseNamedDescendants('chat cua cu dinh cong thanh gom nhung ai').entities.terms, ['chắt'], 'không dấu');
    assert.deepEqual(parseNamedDescendants('Cháu của ông Đinh Văn Hòa là những ai?').entities.chain, ['child', 'child']);
});

test('cháu trai, cháu gái: khóa có dấu và lọc giới tính', () => {
    const girl = parseNamedDescendants('Cháu nội gái của ông Hưng là ai?');
    assert.deepEqual([girl.entities.personName, girl.entities.terms, girl.entities.gender], ['Hưng', ['cháu nội'], 2]);
    assert.deepEqual(parseNamedDescendants('chau trai cua ba hoa').entities.terms, ['cháu'], 'không dấu');
    assert.equal(parseNamedDescendants('Cháu gái của tôi là ai?').entities.self, true);
    assert.equal(parseNamedDescendants('Cháu trai tôi tên gì?').entities.self, true);
    assert.equal(parseNamedDescendants('Cháu gái của bà Hoa lấy chồng chưa?'), null);
});

test('không bắt nhầm', () => {
    assert.equal(parseNamedDescendants('Vợ của Đinh Văn Lâm là ai?'), null, 'không đi xuống');
    assert.equal(parseNamedDescendants('Cháu của ông Bình có bao nhiêu người?'), null, 'câu đếm');
    assert.equal(parseNamedDescendants('Chắt của tôi là ai?'), null, 'người gốc là người hỏi');
    assert.equal(parseNamedDescendants('Con của chú Nam là ai?'), null, 'chú Nam là quan hệ với người hỏi');
});

test('cờ tắt hay bật, câu chắt của người có tên đều có ý định và không qua LLM lập kế hoạch', async () => {
    const saved = process.env.CHATBOT_ACCENT_FIRST;
    const queryPlanner = require('../src/modules/chatbot/queryPlannerService');
    try {
        for (const flag of ['0', '1']) {
            process.env.CHATBOT_ACCENT_FIRST = flag;
            assert.equal(intentParser.parse('chắt của cụ Thành').intent, 'named_descendants', `cờ "${flag}"`);
            const planned = await queryPlanner.planQuery({ message: 'chắt của cụ Thành', forceAI: true });
            assert.equal(planned.planner.source, 'rule_parser', 'ý định đăng ký ở intentRegistry là ý định luật');
            const inLaw = await queryPlanner.planQuery({ message: 'Em dâu của bố tôi là ai?', forceAI: true });
            assert.equal(inLaw.planner.source, 'rule_parser', 'dâu rể theo chuỗi không qua LLM');
        }
    } finally {
        if (saved === undefined) delete process.env.CHATBOT_ACCENT_FIRST;
        else process.env.CHATBOT_ACCENT_FIRST = saved;
    }
});

function stubEngine(t, { search, chain }) {
    const people = new Map([[1, { id: 1, display_name: 'Đinh Công Thành', generation: 1 }], [2, { id: 2, display_name: 'Đinh Công Thành', generation: 2 }]]);
    t.mock.method(memberSearch, 'resolvePerson', async () => search);
    t.mock.method(relationshipEngine, 'getPerson', async (id) => people.get(Number(id)) || null);
    t.mock.method(relationshipEngine, 'loadClanGraph', async () => ({ people, adjacency: new Map() }));
    t.mock.method(relationshipEngine, 'personName', (person) => person.display_name);
    const calls = [];
    t.mock.method(relationshipEngine, 'resolveKinshipChain', async (id, keys) => { calls.push([id, keys]); return chain; });
    return calls;
}

const parsed = { intent: 'named_descendants', confidence: 0.84, entities: { personName: 'Thành', terms: ['chắt'], chain: ['child', 'child', 'child'] } };

test('handler: một người khớp -> liệt kê chắt theo resolveKinshipChain', async (t) => {
    const calls = stubEngine(t, {
        search: { status: 'resolved', person: { id: 1, display_name: 'Đinh Công Thành' } },
        chain: { ok: true, ids: [7, 8], last: [{ id: 7, person: { id: 7, display_name: 'Đinh Văn Quyết' } }, { id: 8, person: { id: 8, display_name: 'Đinh Thị Linh' } }] },
    });
    const payload = await handleNamedDescendants({ clanId: 13, parsed, turn: {} });
    assert.deepEqual(calls, [[1, ['chắt']]]);
    assert.equal(payload.intent, 'relationship_expression');
    assert.equal(payload.answer, 'Theo dữ liệu gia phả hiện tại, chắt của Đinh Công Thành gồm: Đinh Văn Quyết, Đinh Thị Linh.');
    assert.deepEqual(payload.people.map((item) => item.id), [7, 8]);
});

test('handler: trùng tên -> hỏi lại và lưu câu chờ; lượt sau dùng người đã chọn', async (t) => {
    stubEngine(t, {
        search: { status: 'ambiguous', candidates: [{ id: 1, display_name: 'Đinh Công Thành' }, { id: 2, display_name: 'Đinh Công Thành' }] },
        chain: { ok: false, ids: [], last: [] },
    });
    const asked = await handleNamedDescendants({ clanId: 13, parsed, turn: {} });
    assert.equal(asked.needsClarification, true);
    assert.equal(asked.persistChoice, true);
    assert.match(asked.answer, /Bạn muốn hỏi chắt của người nào/);

    const turn = { forced: { personId: 2, subject: 'Thành' } };
    const answered = await handleNamedDescendants({ clanId: 13, parsed, turn });
    assert.equal(turn.forced, null, 'đã dùng lựa chọn');
    assert.equal(answered.answer, 'Theo dữ liệu gia phả hiện tại, chưa có thông tin chắt của Đinh Công Thành.');
});

test('handler: không tìm thấy tên -> nói rõ, không đoán', async (t) => {
    stubEngine(t, { search: { status: 'not_found', candidates: [] }, chain: { ok: false, ids: [], last: [] } });
    const payload = await handleNamedDescendants({ clanId: 13, parsed, turn: {} });
    assert.match(payload.answer, /chưa tìm thấy thành viên khớp với "Thành"/);
    assert.deepEqual(payload.people, []);
});

test('chút, chít của người có tên: chuỗi đi xuống 4 và 5 đời; "hỏi chút" vẫn là lời đệm', () => {
    assert.deepEqual(parseNamedDescendants('Chút của cụ Đinh Công Thành là ai?').entities.chain, ['child', 'child', 'child', 'child']);
    assert.deepEqual(parseNamedDescendants('Chít của cụ Thành gồm những ai?').entities.chain, ['child', 'child', 'child', 'child', 'child']);
    assert.equal(intentParser.parse('hỏi chút bố tôi là ai').intent !== 'named_descendants', true);
});

test('"con cháu" là mọi hậu duệ, không phải "con của cháu"; "X có bao nhiêu con cháu" là câu đếm', () => {
    const { splitKinshipTerms } = require('../src/modules/chatbot/kinshipTermService');
    assert.deepEqual(splitKinshipTerms('con cháu của Đinh Văn Bình').terms.map((term) => term.keys[0]), ['con cháu']);
    const counted = intentParser.parse('Cụ Thành có bao nhiêu con cháu?');
    assert.equal(counted.intent, 'descendant_count');
    assert.equal(intentParser.parse('Ông Đinh Văn Bình có mấy người con cháu?').intent, 'descendant_count', 'không bị parser đếm con lấy mất');
    assert.equal(intentParser.parse('Ông Hòa có mấy người con?').intent, 'list_children');
});
