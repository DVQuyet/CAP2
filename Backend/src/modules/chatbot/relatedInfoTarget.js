// Người được hỏi ở nhánh thông tin người (handlePersonInfoIntent):
//   - cụm xưng hô của người hỏi ("ba toi", "vợ của ông nội tôi"): resolveKinshipReference sẵn có;
//   - người thân của người khác ("Vợ của Đinh Văn Lâm sinh năm nào?", parser intents/relatedInfo.js): tìm người chủ
//     theo tên (trùng tên thì hỏi lại, có câu chờ), rồi đi chuỗi xưng hô từ người đó trên đồ thị của đúng dòng họ.
// Trả { status, person | candidates } như resolveKinshipReference, { reply } khi trả lời thẳng (hỏi lại, chưa ghi
// người thân), hoặc null để handler tìm theo tên. Đồ thị và tìm tên đã lọc quan hệ nhạy cảm theo người xem.
const relationshipEngine = require('./relationshipEngine');
const memberSearch = require('./memberSearchService');
const { resolveKinshipReference } = require('./kinshipReferenceService');
const { buildClarificationResponse } = require('./clarificationService');
const { normalizeAccented } = require('./text/vietnameseText');
const { readingChoicePayload, chosenTermFor } = require('./infoReadingChoice');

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
        success: true,
        intent,
        answer: clarification.answer,
        confidence: 0.4,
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
    const chain = await relationshipEngine.resolveKinshipChain(owner.person.id, keys, { clanId });
    // Chỉ lấy họ hàng ruột khi câu không nói "họ" ("chú của X" không gồm chú họ), như resolveKinshipReference.
    const lastKey = keys[keys.length - 1];
    const matches = (chain.ok ? chain.last : []).filter((item) => / họ$/.test(lastKey) || !/(^|\s)họ(\s|$)/.test(String(item.label || '')));
    const found = matches.map((item) => graph.people.get(Number(item.id))).filter(Boolean);
    if (found.length === 1) return { status: 'resolved', person: found[0] };
    if (found.length > 1) return { status: 'ambiguous', candidates: found };
    const ownerName = relationshipEngine.personName(owner.person);
    return {
        reply: {
            success: true,
            intent: parsed.intent,
            answer: `Theo dữ liệu gia phả hiện tại, tôi chưa tìm thấy ${label} của ${ownerName}.`,
            confidence: 0.4,
            source: 'database',
            subjectPerson: { id: owner.person.id, name: ownerName },
            people: [{ id: owner.person.id, name: ownerName }],
        },
    };
}

async function resolveInfoTarget({ clanId, currentMemberId, names, parsed, turn = null }) {
    if (parsed?.relationOf) return resolveRelatedOf({ clanId, names, parsed, turn });
    const kinship = await resolveKinshipReference({ clanId, currentMemberId, names, chosenTerm: chosenTermFor(turn) });
    // "ba toi" = cha/bà: hỏi lại dạng cách gọi, có câu chờ.
    if (kinship?.expression?.clarification) return { reply: readingChoicePayload(kinship.expression, parsed) };
    return kinship;
}

module.exports = { resolveInfoTarget };
