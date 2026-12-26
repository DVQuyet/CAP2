const { suggestKinship } = require('./titledKinSuggestion');
const relationshipEngine = require('./relationshipEngine');
const memberSearch = require('./memberSearchService');
const { resolveKinshipReference } = require('./kinshipReferenceService');
const { buildClarificationResponse } = require('./clarificationService');
const { normalizeAccented, sentenceMode } = require('./text/vietnameseText');
const { readingChoicePayload, chosenTermFor } = require('./infoReadingChoice');
const { orderedChildrenOf } = require('./childOrder');
const sameName = (a, b) => normalizeAccented(a || '') === normalizeAccented(b || '');

// Người chủ: người vừa chọn ở câu hỏi lại (turn.forced, đúng tên đang hỏi), hoặc tìm theo tên.
async function ownerOf({ clanId, names, turn }) {
    const forced = turn?.forced;
    if (forced?.personId && (!forced.subject || names.some((name) => sameName(name, forced.subject)))) {
        turn.forced = null;
        const person = await relationshipEngine.getPerson(forced.personId, { clanId });
        if (person) return { status: 'resolved', person };
    }
    return memberSearch.resolvePerson({ clanId, names, limit: 3 });
}

function askWhichOwner(intent, owner, subject) {
    const clarification = buildClarificationResponse({ candidates: owner.candidates, reason: 'ambiguous_person', context: { intent, subject } });
    return {
        success: true, intent, answer: clarification.answer, confidence: 0.4,
        needsClarification: true,
        candidates: clarification.candidates,
        subject,
        persistChoice: true, // settleTurnPayload lưu câu chờ để "1" ở lượt sau trả lời câu gốc
    };
}

async function resolveRelatedOf({ clanId, names, parsed, turn }) {
    const subject = names[0];
    const owner = await ownerOf({ clanId, names, turn });
    if (owner.status === 'ambiguous') return { reply: askWhichOwner(parsed.intent, owner, subject) };
    if (owner.status !== 'resolved' || !owner.person) {
        return { reply: { success: true, intent: parsed.intent, answer: `Tôi chưa tìm thấy ${subject} trong gia phả.`, confidence: 0.3, source: 'database', people: [] } };
    }
    const { keys, label } = parsed.relationOf;
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const found = parsed.relationOf.eldest
        ? orderedChildrenOf(graph, owner.person.id).slice(0, 1).map((row) => row.person)
        : await relatedPeople(graph, clanId, owner.person.id, keys);
    if (found.length === 1) return { status: 'resolved', person: found[0] };
    if (found.length > 1) return { status: 'ambiguous', candidates: found };
    const ownerName = relationshipEngine.personName(owner.person);
    return {
        reply: {
            success: true, intent: parsed.intent, confidence: 0.4, source: 'database',
            answer: `Theo dữ liệu gia phả hiện tại, tôi chưa tìm thấy ${label} của ${ownerName}.`,
            subjectPerson: { id: owner.person.id, name: ownerName },
            people: [{ id: owner.person.id, name: ownerName }],
        },
    };
}

async function resolveInfoTarget({ clanId, currentMemberId, names, parsed, turn = null }) {
    if (parsed?.relationOf) return resolveRelatedOf({ clanId, names, parsed, turn });
    const kinship = await resolveKinshipReference({ clanId, currentMemberId, names, chosenTerm: chosenTermFor(turn) });
    if (kinship?.expression?.clarification) return { reply: readingChoicePayload(kinship.expression, parsed) };
    if (parsed.subtype === 'overview' && (!kinship || kinship.status === 'not_found')) {
        const suggestion = await suggestKinship({ clanId, currentMemberId, names, turn, askWhichOwner });
        if (suggestion) return suggestion;
    }
    if (!kinship && names.length > 1 && sentenceMode(names[0]) === 'plain') {
        const owner = await ownerOf({ clanId, names, turn });
        if (owner.status === 'ambiguous') return { reply: askWhichOwner(parsed.intent, owner, names[0]) };
        return owner;
    }
    return kinship;
}

async function relatedPeople(graph, clanId, id, keys) {
    const chain = await relationshipEngine.resolveKinshipChain(id, keys, { clanId });
    const matches = (chain.ok ? chain.last : []).filter((item) => / họ$/.test(keys.at(-1)) || !/(^|\s)họ(\s|$)/.test(String(item.label || '')));
    return matches.map((item) => graph.people.get(Number(item.id))).filter(Boolean);
}
module.exports = { resolveInfoTarget };
