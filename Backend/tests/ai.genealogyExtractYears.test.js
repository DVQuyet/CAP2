// Trích xuất gia phả bằng AI: thiếu năm sinh/mất phải là null, không phải năm 0.
const test = require('node:test');
const assert = require('node:assert/strict');
const { mockRes } = require('./helpers.mockDb');
const llm = require('../src/platform/ai');

let reply = '';
llm.callGroq = async () => reply; // thay trước khi nạp controller vì controller lấy hàm này lúc require
const ai = require('../src/modules/ai/ai.controller');

async function extractYears(member) {
    reply = JSON.stringify({ members: [{ temporary_id: 'p1', full_name: 'Lê An', ...member }], relationships: [] });
    const res = mockRes();
    await ai.extractGenealogyAI({ user: { id: 3 }, body: { prompt: 'Lê An là con ông Bình' } }, res);
    assert.equal(res.statusCode, 200);
    const [{ birth_year, death_year }] = res.body.members;
    return { birth_year, death_year };
}

test('thiếu năm (null, chuỗi rỗng, không có trường, 0, chữ) → null', async () => {
    for (const value of [null, '', undefined, 0, 'không rõ']) {
        assert.deepEqual(await extractYears({ birth_year: value, death_year: value }), { birth_year: null, death_year: null }, String(value));
    }
});

test('có năm thì giữ, kể cả năm dạng chuỗi', async () => {
    assert.deepEqual(await extractYears({ birth_year: 1920, death_year: '1988' }), { birth_year: 1920, death_year: 1988 });
});
