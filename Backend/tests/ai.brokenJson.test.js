// LLM trả JSON bị cắt giữa chừng (hết max_tokens) phải được báo là lỗi AI, không thành "không có dữ liệu" hay nội dung rác.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const groqClient = require('../src/modules/chatbot/groqClient');
const ai = require('../src/modules/ai/ai.controller');
const { parseDraft } = require('../src/modules/ai/postDraft.service');
const { parseSummary } = require('../src/modules/ai/fundSummary.service');
const { planQuery } = require('../src/modules/chatbot/queryPlannerService');

const user = { id: 9, role_id: 3 };
const calls = [];
function reply(text) {
    calls.length = 0;
    groqClient.isGroqConfigured = () => true;
    groqClient.callGroq = async (...args) => { calls.push(args); return text; };
    createMockDb(async () => [[]]);
}
const extract = async () => {
    const res = mockRes();
    await ai.extractGenealogyAI({ user, body: { prompt: 'Ông An có hai con là Bình và Chi' } }, res);
    return res.body;
};
const warningTypes = (body) => body.warnings.map((item) => item.warning_type);

test('trích xuất gia phả: JSON cụt hoặc sai dạng có cảnh báo thử lại; danh sách rỗng thật thì không', async () => {
    for (const broken of ['{"members":[{"temporary_id":"p1","full_name":"Ông An"},{"temporary_id":"p2","full_na', 'Xin lỗi, tôi không làm được', '{"status":"ok"}']) {
        reply(broken);
        const body = await extract();
        assert.deepStrictEqual(body.members, []);
        assert.deepStrictEqual(warningTypes(body), ['ai_response_invalid'], broken);
        assert.strictEqual(calls[0][4]?.requireComplete, true, 'câu bị cắt thì thử model kế tiếp');
    }
    reply('{"members":[],"relationships":[]}');
    assert.deepStrictEqual(warningTypes(await extract()), []);
    reply('```json\n{"members":[{"temporary_id":"p1","full_name":"An"}],"relationships":[]}\n```');
    assert.strictEqual((await extract()).members.length, 1);
});

test('soạn bài đăng: JSON cụt trả 503 chứ không đưa JSON thô làm bản nháp', async () => {
    const broken = '{"title": "Họp họ", "content": "Kính mời bà con';
    assert.strictEqual(parseDraft(broken), null);
    assert.strictEqual(parseDraft(`Đây là bản nháp:\n${broken}`), null);
    assert.deepStrictEqual(parseDraft('Họp họ\nKính mời bà con'), { title: 'Họp họ', content: 'Kính mời bà con' });
    reply(broken);
    const res = mockRes();
    await ai.generatePostDraftAI({ user, body: { idea: 'họp họ' } }, res);
    assert.strictEqual(res.statusCode, 503);
    assert.strictEqual(res.body.code, 'AI_UNAVAILABLE');
    assert.strictEqual(calls[0][4]?.requireComplete, true);
});

test('tóm tắt quỹ: JSON cụt không thành lời tóm tắt', () => {
    assert.strictEqual(parseSummary('{"summary": "Quỹ thu 5.000.000'), null);
    assert.strictEqual(parseSummary('{"summary": "Quỹ ổn định."}'), 'Quỹ ổn định.');
    assert.strictEqual(parseSummary('Quỹ ổn định.'), 'Quỹ ổn định.');
});

test('trợ lý: kế hoạch LLM bị cắt thì về bộ phân tích theo luật và ghi rõ lý do', async () => {
    reply('{"intent":"person_info","entities":["Đinh Văn');
    const { planner } = await planQuery({ message: 'xyz abc khó hiểu', userId: 9, clanId: 1 });
    assert.strictEqual(planner.accepted, false);
    assert.strictEqual(planner.reason, 'GROQ_PLAN_UNAVAILABLE');
});
