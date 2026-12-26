// Trả lời "Chắt của cụ Đinh Công Thành gồm những ai?" (intent named_descendants, parser intents/namedDescendants.js).
// Tìm người theo tên trong đúng dòng họ (memberSearch: thành viên thường không thấy người bị ẩn), trùng tên thì hỏi lại
// rồi nhớ lựa chọn; đi xuống theo resolveKinshipChain như câu "<quan hệ> của <tên>".
const { describeMarriages, childMatches } = require('./descendantMarriages');
const relationshipEngine = require('./relationshipEngine');
const memberSearch = require('./memberSearchService');
const { pickRelationshipReading } = require('./relationshipParsing');
const { describePersonBrief } = require('./chatbotFormat');
const { normalizeAccented } = require('./text/vietnameseText');
const { needsCurrentPersonAnswer } = require('./dataIntentHandlers');
const { nearMatchAnswer } = require('./nearName');
const { loadAskedPerson } = require('./askedPerson');

const INTENT = 'relationship_expression';
const nameOf = (person) => relationshipEngine.personName(person);

// Người gốc: người đã chọn ở lượt hỏi lại (turn.forced) hoặc kết quả tìm theo tên.
async function findBase({ clanId, personName, turn }) {
    const forced = turn?.forced;
    if (forced?.personId && (!forced.subject || normalizeAccented(forced.subject) === normalizeAccented(personName))) {
        turn.forced = null;
        const chosen = await relationshipEngine.getPerson(forced.personId, { clanId });
        if (chosen) return { status: 'resolved', person: chosen, candidates: [chosen] };
    }
    return memberSearch.resolvePerson({ clanId, names: [personName] });
}

async function askWhichPerson({ clanId, personName, label, candidates }) {
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const described = candidates.map((person) => describePersonBrief(graph.people.get(Number(person.id)) || person, graph, nameOf));
    return {
        success: true,
        intent: INTENT,
        answer: nearMatchAnswer({ subject: personName, candidates, labels: described, ask: `${label} của` })
            || `Có ${candidates.length} người tên "${personName}" trong gia phả: ${described.map((item, index) => `${index + 1}. ${item}`).join('; ')}. Bạn muốn hỏi ${label} của người nào? (bấm chọn hoặc trả lời số thứ tự)`,
        subject: personName,
        candidates: candidates.map((person, index) => ({ id: person.id, name: nameOf(person), generation: person.generation || null, description: described[index] })),
        confidence: 0.5,
        needsClarification: true,
        persistChoice: true,
        people: candidates.map((person) => ({ id: person.id, name: nameOf(person) })),
    };
}

// "Cháu gái của tôi": người gốc là người hỏi.
async function selfBase({ clanId, currentMemberId }) {
    const person = currentMemberId ? await relationshipEngine.getPerson(currentMemberId, { clanId }) : null;
    return { status: person ? 'resolved' : 'not_found', person };
}

async function handleNamedDescendants(ctx) {
    const { clanId, currentMemberId, parsed, turn } = ctx;
    const { personName, terms, chain, readings, gender, self, kinOfSelf, count, marriage } = parsed.entities || {};
    const suffix = gender ? (gender === 2 ? ' gái' : ' trai') : '';
    if (self && !currentMemberId) return { success: true, intent: INTENT, answer: needsCurrentPersonAnswer(), confidence: 0.2, needsPersonSelection: true };
    if (kinOfSelf) {
        const { person, payload } = await loadAskedPerson(ctx, { self: false, names: [personName] });
        if (!person) return payload;
        return handleNamedDescendants({ ...ctx, turn: { ...turn, forced: { personId: person.id } }, parsed: { ...parsed, entities: { ...parsed.entities, kinOfSelf: false } } });
    }
    const search = self ? await selfBase({ clanId, currentMemberId }) : await findBase({ clanId, personName, turn });
    if (search.status === 'ambiguous') return askWhichPerson({ clanId, personName, label: terms.join(' của ') + suffix, candidates: search.candidates });
    if (!search.person) {
        return {
            success: true,
            intent: INTENT,
            answer: `Theo dữ liệu gia phả hiện tại, tôi chưa tìm thấy thành viên khớp với "${personName}".`,
            confidence: 0.5,
            people: [],
        };
    }

    const base = search.person;
    const baseName = self ? 'bạn' : nameOf(base);
    const ast = await pickRelationshipReading({ terms, chain, readings }, { clanId, currentMemberId: base.id, owner: baseName });
    if (ast.clarification) return ast.clarification;
    const label = ast.terms.join(' của ') + suffix;
    const found = marriage && chain.length === 1 ? await childMatches(base.id, clanId) : await relationshipEngine.resolveKinshipChain(base.id, ast.terms.slice().reverse(), { clanId });
    const all = found.ok ? found.last.map((item) => item.person || item) : [];
    const people = gender ? all.filter((person) => Number(person.gender) === gender) : all;
    if (!people.length) {
        return {
            success: true,
            intent: INTENT,
            answer: `Theo dữ liệu gia phả hiện tại, chưa có thông tin ${label} của ${baseName}.`,
            confidence: 0.6,
            sourcePerson: { id: base.id, name: baseName },
            people: [],
        };
    }
    if (marriage) return describeMarriages(await relationshipEngine.loadClanGraph(clanId), base, label, people, found.last);
    return {
        success: true,
        intent: INTENT,
        answer: `Theo dữ liệu gia phả hiện tại, ${label} của ${baseName} ${people.length > 1 ? (count ? `gồm ${people.length} người` : 'gồm') : 'là'}: ${people.map(nameOf).join(', ')}.`,
        confidence: parsed.confidence || 0.8,
        sourcePerson: { id: base.id, name: baseName },
        people: people.map((person) => ({ id: person.id, name: nameOf(person) })),
    };
}

module.exports = { handleNamedDescendants };
