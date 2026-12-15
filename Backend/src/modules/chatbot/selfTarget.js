// Người được hỏi là chính người hỏi ("con cả của tôi", "em út của tôi") hay một người nêu tên.
// Trả { target } để xử lý tiếp, hoặc { target: null, reply } (reply = null khi resolveNamedPerson đã tự trả lời).
const relationshipEngine = require('./relationshipEngine');
const { needsCurrentPersonAnswer } = require('./dataIntentHandlers');

async function selfOrNamedPerson(resolveNamedPerson, { res, clanId, currentMemberId, parsed }) {
    const names = [].concat(parsed.entities.targetName || []);
    if (names.length !== 1 || names[0] !== 'tôi') {
        return { target: await resolveNamedPerson(res, clanId, parsed.intent, parsed.entities.targetName, currentMemberId), reply: null };
    }
    const target = currentMemberId ? await relationshipEngine.getPerson(currentMemberId, { clanId }) : null;
    if (target) return { target, reply: null };
    return { target: null, reply: { success: true, intent: parsed.intent, answer: needsCurrentPersonAnswer(), confidence: 0.2, needsPersonSelection: true } };
}

module.exports = { selfOrNamedPerson };
