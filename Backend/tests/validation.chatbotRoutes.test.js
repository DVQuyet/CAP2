const test = require('node:test');
const assert = require('node:assert/strict');
const { mockRes } = require('./helpers.mockDb');
const { listRoutes } = require('./helpers.routeTable');
const schemas = require('../src/shared/validation/schemas');

const routes = listRoutes();
const cases = [
    ['POST', '/api/chatbot/ask', schemas.chatbotAsk, { body: { message: 'a'.repeat(1000), clanId: 2, currentMemberId: 3 } }, [
        { body: { message: {} } }, { body: { message: [] } },
    ]],
    ['POST', '/api/chatbot/message', schemas.chatbotAsk, { body: { message: 'Ông nội tôi là ai?', sessionId: 'tree-session' } }, [
        { body: {} },
    ]],
    ['POST', '/api/chatbot/voice', schemas.chatbotVoice, { body: { transcript: 'Ông nội tôi là ai?' } }, [
        { body: { transcript: [] } }, { body: { message: {} } },
    ]],
    ['DELETE', '/api/chatbot/history', schemas.chatbotClearHistory, { query: { clanId: '2', currentMemberId: '3' } }, [
        { query: { clan_id: ['2', '3'] } }, { query: { current_member_id: '-1' } },
    ]],
    ['POST', '/api/chatbot/messages/:id/feedback', schemas.chatbotFeedback, { params: { id: '3' }, body: { rating: '1.0', comment: 'a' + ' '.repeat(500) + 'b' } }, [
        { params: { id: 'abc' }, body: { rating: 1 } },
        { params: { id: '3' }, body: { rating: 0 } },
        { params: { id: '3' }, body: { rating: -1, comment: 2 } },
        { params: { id: '3' }, body: { rating: 1, comment: 'a'.repeat(501) } },
    ]],
];

for (const [method, path, schema, valid, invalid] of cases) {
    test(`${method} ${path} kiểm tra đúng đầu vào`, () => {
        const route = routes.find((item) => item.method === method && item.path === path);
        assert.ok(route.handlers.includes(schema));
        let called = false;
        schema(valid, mockRes(), () => { called = true; });
        assert.equal(called, true);
        for (const req of invalid) {
            const res = mockRes();
            schema(req, res, () => assert.fail('Dữ liệu sai đã đến handler'));
            assert.equal(res.statusCode, 400);
            assert.equal(res.body.success, false);
        }
    });
}
