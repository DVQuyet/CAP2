// Hỏi trợ lý qua đúng hàm POST /api/chatbot/ask, sau khi thay DB thật bằng DB giả.
const db = require('../../src/config/db');
const { ACCOUNT_ID } = require('./datasets');
const { fakeQuery, useDataset } = require('./fakeDb');

db.query = fakeQuery;
db.execute = fakeQuery;
db.getConnection = async () => ({
    query: fakeQuery,
    execute: fakeQuery,
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => {},
    release: () => {},
});

const controller = require('../../src/modules/chatbot/chatbotController');

async function ask(message, sessionId, dataset = 'dinh') {
    const currentDataset = useDataset(dataset);
    const res = { statusCode: 200, body: null, headersSent: false };
    res.status = (code) => { res.statusCode = code; return res; };
    res.json = (body) => { res.body = body; res.headersSent = true; return res; };
    const req = {
        body: { message, clanId: currentDataset.clanId, currentMemberId: currentDataset.me, sessionId },
        user: { id: ACCOUNT_ID, role_name: 'member', person_id: currentDataset.me },
        app: { locals: {} },
    };
    const started = process.hrtime.bigint();
    await controller.ask(req, res);
    return { status: res.statusCode, body: res.body || {}, ms: Number(process.hrtime.bigint() - started) / 1e6 };
}

module.exports = { ask };
