// Chạy câu hỏi mẫu qua trợ lý và chấm từng câu trả lời.
const { ask } = require('./ask');
const { resetPreferences } = require('./fakeDb');

// --ask "câu 1|câu 2": chỉ in câu trả lời, không chấm.
async function printAnswers(askIndex) {
    for (const [index, question] of String(process.argv[askIndex + 1] || '').split('|').entries()) {
        const datasetIndex = process.argv.indexOf('--dataset');
        const response = await ask(question, `ask-${index}`, datasetIndex > -1 ? process.argv[datasetIndex + 1] : 'dinh');
        console.log(`[${response.body.intent || response.body.code || ''}] ${question}\n    → ${String(response.body.answer || response.body.message || '').replace(/\n/g, ' ').slice(0, 300)}`);
    }
}

async function runCases(cases) {
    const results = [];
    const treeFieldProblems = [];
    for (const [index, [group, question, expected, note, forbidden, dataset, session]] of cases.entries()) {
        if (!session || session !== cases[index - 1]?.[6]) resetPreferences();
        const response = await ask(question, session || `case-${index}`, dataset);
        const answer = String(response.body.answer || response.body.message || '');
        const ok = expected.test(answer) && !(forbidden && forbidden.test(answer));
        results.push({ group, question, answer, ok, note, ms: response.ms, status: response.status, intent: response.body.intent || response.body.code || '', personIds: response.body.personIds, messageId: response.body.messageId });
        // Trường cho nút "Xem trên cây": mọi câu trả lời thành công có personIds (mảng), câu hỏi quan hệ có relationshipPath (mảng).
        const body = response.body;
        const isRelationship = /relationship|by_kinship/.test(String(body.intent || ''));
        if (body.success !== false && (!Array.isArray(body.personIds) || (isRelationship && !Array.isArray(body.relationshipPath)))) {
            treeFieldProblems.push(`${question} (${body.intent})`);
        }
    }
    return { results, treeFieldProblems };
}

async function runConversation(turns) {
    resetPreferences();
    const conversation = [];
    for (const [question, expected, forbidden] of turns) {
        const response = await ask(question, 'conversation');
        const answer = String(response.body.answer || response.body.message || '');
        conversation.push({ question, answer, ok: expected.test(answer) && !(forbidden && forbidden.test(answer)), status: response.status, intent: response.body.intent || response.body.code || '' });
    }
    return conversation;
}

module.exports = { printAnswers, runCases, runConversation };
