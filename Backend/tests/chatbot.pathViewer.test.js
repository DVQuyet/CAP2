process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

// Q-8: GET /api/chatbot/path — thành viên thường luôn đi từ hồ sơ của chính mình; manager/admin giữ tra A–B tùy ý.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const relationshipEngine = require('../src/modules/chatbot/relationshipEngine');
const controller = require('../src/modules/chatbot/chatbotController');

const OWN_ID = 5;
const OTHER_ID = 7;
const TARGET_ID = 8;
const CLAN = 13;

const run = async (user) => {
    createMockDb(async (sql) => {
        if (/^SELECT p.id FROM accounts a JOIN people p/.test(sql)) return [[{ id: OWN_ID }]];
        if (/LEFT JOIN account_clans/.test(sql)) return [[{ clan_id: CLAN }]];
    });
    const seen = [];
    const original = relationshipEngine.findRelationship;
    relationshipEngine.findRelationship = async (sourceId) => { seen.push(sourceId); return { found: false }; };
    const res = mockRes();
    try {
        await controller.getPath({ query: { clanId: CLAN, sourceId: OTHER_ID, targetId: TARGET_ID }, user }, res);
    } finally {
        relationshipEngine.findRelationship = original;
    }
    return { seen, res };
};

test('thành viên thường: sourceId của người khác bị thay bằng hồ sơ của chính mình', async () => {
    const { seen } = await run({ id: 9, role_id: 3, role_name: 'member', person_id: OWN_ID });
    assert.deepEqual(seen, [OWN_ID]);
});

test('manager giữ hành vi tra A–B: dùng đúng sourceId được gửi', async () => {
    const { seen } = await run({ id: 10, role_id: 2, role_name: 'manager', person_id: OWN_ID, clan_id: CLAN });
    assert.deepEqual(seen, [OTHER_ID]);
});

test('admin giữ hành vi tra A–B: dùng đúng sourceId được gửi', async () => {
    const { seen } = await run({ id: 1, role_id: 1, role_name: 'admin', person_id: OWN_ID });
    assert.deepEqual(seen, [OTHER_ID]);
});
