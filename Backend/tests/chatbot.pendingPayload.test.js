const test = require('node:test');
const assert = require('node:assert/strict');
const { createClarificationRepository } = require('../src/modules/chatbot/clarificationRepository');
const memory = require('../src/modules/chatbot/conversationMemoryService');
const { chooseOption } = require('../src/modules/chatbot/clarificationService');

test('hỏi lại 40 KiB thay bản cũ, nhận số 1 và hết hiệu lực khi xóa', async t => {
    let row;
    const db = { async query(sql, params) {
        if (sql.startsWith('INSERT')) row = params[2];
        else if (sql.startsWith('SELECT')) return [row ? [{ payload: row }] : []];
        else if (sql.includes('AND conversation_id =')) row = null;
        return [{}];
    } };
    const scope = { accountId: 7, conversationId: 8, memorySessionId: '7:8:oversize' };
    memory.setClarificationRepository(createClarificationRepository(() => db));
    t.after(() => { memory.setClarificationRepository(null); memory.clearConversationMemory(scope.memorySessionId); });
    await memory.savePendingClarification(scope, { question: 'Câu cũ' });
    const pending = { question: 'Chọn ai?', options: [{ id: 15, label: 'An' }], detail: 'x'.repeat(40960) };
    await memory.savePendingClarification(scope, pending);
    assert.ok(Buffer.byteLength(row) < 32768);
    const loaded = await memory.loadPendingClarification(scope);
    assert.deepEqual(loaded, pending);
    assert.equal(chooseOption('1', loaded.options).option.id, 15);
    assert.equal(await memory.loadPendingClarification({ ...scope, memorySessionId: 'khác' }), null);
    await memory.clearPendingClarification(scope);
    assert.equal(await memory.loadPendingClarification(scope), null);
});
