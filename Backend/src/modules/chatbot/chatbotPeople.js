const { storeTurnAnswer } = require('./chatbotHistoryStore');
const { normalizeName } = require('./chatbotReplies');
const { createClarificationResponses } = require('./clarificationResponses');
const { needsCurrentPersonAnswer } = require('./dataIntentHandlers');
const { labelWithOrder } = require('./kinshipBirthOrder');
const { resolveKinshipReference } = require('./kinshipReferenceService');
const memberSearch = require('./memberSearchService');
const { askedName, ASK_WHO_ANSWER } = require('./plannedEntities');
const relationshipEngine = require('./relationshipEngine');

const { ambiguityResponse, askKinOrderClarification, narrowedResponse } = createClarificationResponses({ storeTurnAnswer });

function isSelfReferenceName(value) {
    const text = Array.isArray(value) ? String(value[0] || '') : String(value || '');
    return /^(tôi|toi|mình|minh|con|em|cháu|chau|tui|tao)$/i.test(text.trim());
}

async function notFoundResponse(res, intent, name) {
    const body = {
        success: false,
        code: 'PERSON_NOT_FOUND',
        intent,
        answer: askedName(name) ? `Theo dữ liệu gia phả hiện tại, tôi chưa tìm thấy thành viên khớp với "${askedName(name)}".` : ASK_WHO_ANSWER,
        confidence: 0,
        personIds: [],
    };
    body.messageId = await storeTurnAnswer(res, body);
    return res.status(200).json(body);
}

async function resolveNamedPerson(res, clanId, intent, names, currentMemberId = null) {
    // Người dùng vừa chọn một ứng viên khi được hỏi lại: dùng đúng người đó (một lần, đúng tên đang hỏi).
    const forced = res?.locals?.chatbotTurn?.forced;
    if (forced?.personId) {
        const asked = [].concat(names || []).map(normalizeName);
        if (!forced.subject || asked.includes(normalizeName(forced.subject))) {
            res.locals.chatbotTurn.forced = null;
            const person = await relationshipEngine.getPerson(forced.personId, { clanId });
            if (person) return person;
        }
    }
    const kinship = await resolveKinshipReference({ clanId, currentMemberId, names, forced });
    if (kinship?.status === 'resolved') return kinship.person;
    if (kinship?.status === 'ambiguous') {
        await ambiguityResponse(res, intent, kinship.candidates, kinship.owner || (Array.isArray(names) ? names[0] : names), clanId);
        return null;
    }
    if (kinship?.status === 'not_found') {
        const body = {
            success: false,
            code: 'PERSON_NOT_FOUND',
            intent,
            answer: `Theo dữ liệu gia phả hiện tại, tôi chưa tìm thấy ${labelWithOrder(kinship.label)}${kinship.owner ? '' : ' của bạn'}.`,
            confidence: 0,
        };
        body.personIds = [];
        body.messageId = await storeTurnAnswer(res, body);
        res.status(200).json(body);
        return null;
    }

    const result = await memberSearch.resolvePerson({ clanId, names });
    if (result.status === 'not_found') {
        await notFoundResponse(res, intent, names);
        return null;
    }
    if (result.status === 'ambiguous') {
        await ambiguityResponse(res, intent, result.candidates, Array.isArray(names) ? names[0] : names, clanId);
        return null;
    }
    return result.person;
}

// Người được hỏi: chính người dùng ("tôi") hoặc người gọi tên. person rỗng nghĩa là đã có phản hồi (lỗi/đa nghĩa).
async function resolveSubjectPerson({ res, clanId, currentMemberId, parsed }) {
    const names = parsed.entities?.targetName;
    if (parsed.entities?.source === 'current_member' || !Array.isArray(names) || !names.length) {
        if (!currentMemberId) {
            return { response: { success: true, intent: parsed.intent, answer: needsCurrentPersonAnswer(), confidence: 0.2, needsPersonSelection: true } };
        }
        const person = await relationshipEngine.getPerson(currentMemberId, { clanId });
        return person
            ? { person }
            : { response: { success: false, intent: parsed.intent, answer: 'Tôi chưa xác định được thành viên bạn đang hỏi.', confidence: 0 } };
    }
    const person = await resolveNamedPerson(res, clanId, parsed.intent, names, currentMemberId);
    return person ? { person } : { response: null };
}

module.exports = {
    resolveNamedPerson,
    isSelfReferenceName,
    resolveSubjectPerson,
    ambiguityResponse,
    narrowedResponse,
    askKinOrderClarification,
};
