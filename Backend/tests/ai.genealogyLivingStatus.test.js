const test = require('node:test');
const assert = require('node:assert/strict');
const { mockRes } = require('./helpers.mockDb');
const llm = require('../src/platform/ai');

let reply;
let systemPrompt;
llm.callGroq = async (prompt) => {
    systemPrompt = prompt;
    return reply;
};
const ai = require('../src/modules/ai/ai.controller');

async function extract() {
    const res = mockRes();
    await ai.extractGenealogyAI({ user: { id: 3 }, body: { prompt: 'Trích xuất các thành viên trong họ.' } }, res);
    assert.equal(res.statusCode, 200);
    return res.body;
}

test('genealogy extraction preserves all three living statuses', async () => {
    const entries = [
        [{}, null],
        [{ is_living: null }, null],
        [{ is_living: '' }, null],
        [{ is_living: 'không rõ' }, null],
        [{ is_living: true }, 1],
        [{ is_living: 'Còn sống', death_year: 1990 }, 1],
        [{ is_living: false }, 0],
        [{ is_living: 'đã mất' }, 0],
        [{ death_year: '1990' }, 0],
        [{ death_date: '1990-03-20' }, 0],
        [{ death_year: true, death_date: 'không rõ' }, null],
        [{ death_date: '1990-02-30' }, null],
        [{ is_living: [1], death_year: [1990], death_date: ['1990-03-20'] }, null],
        [{ living_status: 'alive' }, 1],
        [{ life_status: 'deceased' }, 0],
    ];
    reply = JSON.stringify({ members: entries.map(([member], i) => ({ full_name: `An ${i}`, ...member })) });
    const result = await extract();
    assert.deepEqual(result.members.map(member => member.is_living), entries.map(([, expected]) => expected));
    assert.equal(result.members[5].death_year, null);
    assert.match(systemPrompt, /"is_living": null/);
    assert.deepEqual(result.warnings, []);
});

test('genealogy extraction distinguishes unavailable model, malformed output, and an empty result', async () => {
    reply = null;
    const unavailable = (await extract()).warnings[0];
    assert.equal(unavailable.warning_type, 'ai_model_unavailable');
    assert.match(unavailable.message, /tạm thời không phản hồi/);
    reply = '{}';
    const invalid = (await extract()).warnings[0];
    assert.equal(invalid.warning_type, 'ai_response_invalid');
    assert.match(invalid.message, /thử lại hoặc chia đoạn/);
    reply = '{"members":[]}';
    assert.deepEqual((await extract()).warnings, []);
});
