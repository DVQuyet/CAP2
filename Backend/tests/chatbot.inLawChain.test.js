// Chuỗi xưng hô có dâu/rể (L15): intents/inLawChain.js đọc có dấu, dùng ở cả hai chế độ cờ.
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseInLawChain } = require('../src/modules/chatbot/intents/inLawChain');
const intentParser = require('../src/modules/chatbot/intentParserService');
const buildInLaws = require('../scripts/chatbot-e2e/datasetInLaws');

test('dâu rể theo chuỗi: kế hoạch relationship_expression tính từ người hỏi', () => {
    const result = parseInLawChain('Em dâu của bố tôi là ai?');
    assert.equal(result.intent, 'relationship_expression');
    assert.equal(result.ast.base, 'me');
    assert.deepEqual(result.terms, ['em dâu', 'cha']);
    assert.deepEqual(result.ast.steps, ['father', 'younger_brother', 'spouse']);
    assert.deepEqual(parseInLawChain('Em rể của mẹ tôi là ai?').terms, ['em rể', 'mẹ']);
    assert.deepEqual(parseInLawChain('Chị dâu của tía tôi tên gì?').terms, ['chị dâu', 'cha'], 'phương ngữ');
    assert.ok(parseInLawChain('em dau cua bo toi la ai').ast.steps.length, 'không dấu');
});

test('không bắt nhầm', () => {
    assert.equal(parseInLawChain('Anh rể tôi là ai?'), null, 'một từ: parseKinshipLookup lo');
    assert.equal(parseInLawChain('Em trai của bố tôi là ai?'), null, 'không có dâu/rể');
    assert.equal(parseInLawChain('Em dâu của bố tôi sinh năm nào?'), null, 'hỏi trường thông tin');
    assert.equal(parseInLawChain('Con dâu của Đinh Văn Hùng là ai?'), null, 'người gốc là người khác');
});

test('cả hai chế độ cờ đều hiểu câu dâu rể theo chuỗi', () => {
    const saved = process.env.CHATBOT_ACCENT_FIRST;
    try {
        for (const flag of ['0', '1']) {
            process.env.CHATBOT_ACCENT_FIRST = flag;
            assert.equal(intentParser.parse('Em dâu của bố tôi là ai?').intent, 'relationship_expression', `cờ "${flag}"`);
            assert.equal(intentParser.parse('Anh rể tôi là ai?').intent, 'find_by_kinship', `cờ "${flag}"`);
        }
    } finally {
        if (saved === undefined) delete process.env.CHATBOT_ACCENT_FIRST;
        else process.env.CHATBOT_ACCENT_FIRST = saved;
    }
});

test('dữ liệu đo dâu rể: thêm người mới, người có sẵn giữ nguyên', () => {
    const helpers = {
        person: (id, displayName, gender, generation, extra = {}) => ({ id, display_name: displayName, gender, generation, ...extra }),
        family: (id, fatherId, motherId) => ({ id, father_id: fatherId, mother_id: motherId }),
        child: (familyId, personId, sortOrder) => ({ family_id: familyId, person_id: personId, sort_order: sortOrder }),
        M: 1,
        F: 2,
    };
    const base = {
        clanId: 15,
        me: 30,
        people: [{ id: 30, clan_id: 15, display_name: 'Trần Văn Minh' }],
        families: [{ id: 3, clan_id: 15, father_id: 6, mother_id: 7 }],
        children: [{ family_id: 3, person_id: 30, sort_order: 1 }],
        clan: { id: 15 },
    };
    const before = JSON.stringify(base);
    const inLaws = buildInLaws(base, 415, helpers);
    assert.equal(JSON.stringify(base), before, 'không sửa dòng họ gốc');
    assert.equal(inLaws.clanId, 415);
    assert.equal(inLaws.me, 30);
    assert.ok(inLaws.people.every((row) => row.clan_id === 415));
    assert.equal(inLaws.people[0].display_name, 'Trần Văn Minh');
    assert.ok(inLaws.people.slice(1).every((row) => row.id >= 40), 'người mới có id riêng');
});
