// Người được nhắc trong câu lên kế hoạch ("giỗ ông nội", "giỗ Trần Văn Hưng", "mừng thọ bà nội") bằng luồng sẵn có:
//   - người vừa chọn ở câu hỏi lại (turn.forced, đúng cụm đang hỏi);
//   - cụm xưng hô của người hỏi: resolveKinshipReference ("ba toi" cha/bà ra người khác nhau thì hỏi lại cách gọi);
//   - họ tên: memberSearch.resolvePerson (trùng tên thì hỏi lại, có câu chờ để "1" ở lượt sau trả lời câu gốc).
// Trả { person } hoặc { reply } (payload hỏi lại / không tìm thấy). Đồ thị và tìm tên đã lọc theo quyền người xem.
const relationshipEngine = require('./relationshipEngine');
const memberSearch = require('./memberSearchService');
const { resolveKinshipReference } = require('./kinshipReferenceService');
const { splitKinshipTerms } = require('./kinshipTermService');
const { buildClarificationResponse } = require('./clarificationService');
const { readingChoicePayload, chosenTermFor } = require('./infoReadingChoice');
const { needsCurrentPersonAnswer } = require('./dataIntentHandlers');
const { normalizeAccented, sentenceMode, stripAll } = require('./text/vietnameseText');
const { words, isSelf } = require('./intents/accentMatch');
const { makeNameAlternatives, TITLE_WORDS } = require('./intents/shared');

const INTENT = 'plan_event';
const ENDS_WITH_SELF = words('\\b{self}$');
const sameName = (a, b) => normalizeAccented(a || '') === normalizeAccented(b || '');
const capitalizeFirst = (text) => text.charAt(0).toLocaleUpperCase('vi-VN') + text.slice(1);

const reply = (answer, extra = {}) => ({ success: true, intent: INTENT, answer, confidence: 0.4, source: 'database', people: [], ...extra });

function askWhichPerson(candidates, subject) {
    const clarification = buildClarificationResponse({ candidates, reason: 'ambiguous_person', context: { intent: INTENT, subject } });
    return reply(clarification.answer, {
        needsClarification: true,
        candidates: clarification.candidates,
        subject,
        persistChoice: true, // settleTurnPayload lưu câu chờ để "1" ở lượt sau trả lời câu gốc
    });
}

// "ba toi" (cha / bà): hỏi lại bằng cách gọi; mỗi lựa chọn mang sẵn câu lên kế hoạch có dấu.
function askWhichTerm(expression, label) {
    const payload = readingChoicePayload(expression, { intent: INTENT });
    if (Array.isArray(payload.clarificationTerms)) {
        payload.suggestions = payload.clarificationTerms.map((term) => ({ type: 'quick_question', text: `Lên kế hoạch ${label} ${term} của tôi` }));
    }
    return payload;
}

async function forcedPerson({ clanId, who, turn }) {
    const forced = turn?.forced;
    if (!forced?.personId || (forced.subject && !sameName(forced.subject, who))) return null;
    turn.forced = null;
    return relationshipEngine.getPerson(forced.personId, { clanId });
}

async function byKinship({ clanId, currentMemberId, who, label, turn }) {
    const selfWord = sentenceMode(who) === 'plain' ? 'toi' : 'tôi';
    const names = ENDS_WITH_SELF.test(who) ? [who] : [`${who} ${selfWord}`, who];
    const kinship = await resolveKinshipReference({ clanId, currentMemberId, names, chosenTerm: chosenTermFor(turn) });
    if (!kinship) return null;
    if (kinship.status === 'resolved') return { person: kinship.person };
    if (kinship.expression?.clarification) return { reply: askWhichTerm(kinship.expression, label) };
    if (kinship.status === 'ambiguous') return { reply: askWhichPerson(kinship.candidates, who) };
    return { reply: reply(`Theo dữ liệu gia phả hiện tại, tôi chưa tìm thấy ${kinship.label || who} của bạn.`) };
}

// Tìm tên trả cả người gần giống ("Trần Văn Toàn" ra Trần Văn Cả): chỉ giữ người có đủ các chữ đã gõ trong tên
// (câu có dấu so theo dấu; câu không dấu so không dấu, nên "tran van hung" còn cả Hùng lẫn Hưng và phải hỏi lại).
function hasAllWords(person, asked) {
    const plain = sentenceMode(asked) === 'plain';
    const form = (text) => (plain ? stripAll(normalizeAccented(text)) : normalizeAccented(text));
    const own = new Set(form(relationshipEngine.personName(person) || person.name || '').split(/\s+/));
    return form(asked).split(/\s+/).every((word) => own.has(word));
}

async function byName({ clanId, who }) {
    const bare = who.replace(TITLE_WORDS, '').trim();
    const names = [...new Set([...makeNameAlternatives(who), bare].filter(Boolean))];
    const found = await memberSearch.resolvePerson({ clanId, names, limit: 3 });
    if (found.near) return { reply: askWhichPerson(found.candidates, who) };
    const pool = found.status === 'ambiguous' ? found.candidates : (found.person ? [found.person] : []);
    const matches = pool.filter((person) => hasAllWords(person, bare || who));
    if (matches.length > 1) return { reply: askWhichPerson(matches, who) };
    if (matches.length === 1) return { person: matches[0] };
    return { reply: reply(`Tôi chưa tìm thấy ${capitalizeFirst(who)} trong gia phả.`) };
}

async function resolvePlanPerson({ clanId, currentMemberId, who, label, turn }) {
    const forced = await forcedPerson({ clanId, who, turn });
    if (forced) return { person: forced };
    if (isSelf(who)) {
        const self = currentMemberId ? await relationshipEngine.getPerson(currentMemberId, { clanId }) : null;
        return self ? { person: self } : { reply: reply(needsCurrentPersonAnswer(), { needsPersonSelection: true }) };
    }
    const { terms, rest } = splitKinshipTerms(who);
    const kinshipOnly = terms.length > 0 && rest.every((word) => isSelf(word));
    if (kinshipOnly && !currentMemberId) return { reply: reply(needsCurrentPersonAnswer(), { needsPersonSelection: true }) };
    if (currentMemberId) {
        const kin = await byKinship({ clanId, currentMemberId, who, label, turn });
        if (kin) return kin;
    }
    return byName({ clanId, who });
}

module.exports = { resolvePlanPerson };
