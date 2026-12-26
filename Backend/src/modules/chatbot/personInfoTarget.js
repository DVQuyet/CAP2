// Người được hỏi trong câu "X là ai", "X sinh năm nào" (intent person_info): một người, vài người, hay phải hỏi lại.
// Trả { people } để trả lời, hoặc { reply } khi đã có câu trả lời (hỏi lại chọn người, chưa ghi người thân...).
const relationshipEngine = require('./relationshipEngine');
const memberSearch = require('./memberSearchService');
const { resolveInfoTarget } = require('./relatedInfoTarget');
const { describePersonBrief, relativesOf, birthYearOf } = require('./chatbotFormat');
const { normalizeAccented } = require('./text/vietnameseText');
const { nearMatchAnswer, isNear } = require('./nearName');

const MAX_CHOICES = 8;
// Hỏi một mục cụ thể ("Hùng sinh năm nào?") mà chỉ có vài người khớp thì trả lời luôn cho từng người, khỏi hỏi lại.
const MAX_ANSWERED = 3;

const { personName } = relationshipEngine;
const sameText = (left, right) => normalizeAccented(left || '') === normalizeAccented(right || '');

// Lựa chọn vừa bấm ở câu hỏi lại (hoặc đã chọn trước đó trong hội thoại) cho đúng tên đang hỏi. Dùng một lần.
// "X là ai" hỏi lại từ đầu thì kể đủ mọi người tên X, không dùng lựa chọn của lượt cũ.
async function takeChosen(turn, subjects, { clanId, isOverview }) {
    const forced = turn?.forced;
    if (!forced?.personId || !subjects.some((subject) => sameText(subject, forced.subject))) return null;
    turn.forced = null;
    if (forced.remembered && isOverview) return null;
    return relationshipEngine.getPerson(forced.personId, { clanId });
}

// Mô tả từng người sao cho không ai giống ai: đời, năm sinh, cha mẹ; vẫn trùng thì thêm vợ/chồng, con; cuối cùng là số hồ sơ.
function distinctBriefs(people, graph) {
    const personOf = (person) => graph?.people.get(Number(person.id)) || person;
    const labels = people.map((person) => describePersonBrief(personOf(person), graph, personName));
    const repeated = (index, list) => list.filter((label) => label === list[index]).length > 1;
    const withFamily = labels.map((label, index) => {
        if (!repeated(index, labels) || !graph) return label;
        const { spouses, children } = relativesOf(graph, people[index].id);
        const spouseWord = Number(people[index].gender) === 2 ? 'chồng' : 'vợ';
        const notes = [spouses.length ? `${spouseWord}: ${spouses.map(personName).join(', ')}` : null, children.length ? `con: ${children.map(personName).join(', ')}` : null].filter(Boolean);
        return notes.length ? `${label}, ${notes.join('; ')}` : label;
    });
    return withFamily.map((label, index) => (repeated(index, withFamily) ? `${label}, hồ sơ số ${people[index].id}` : label));
}

async function askWhichPerson({ clanId, subject, matches, parsed, planner }) {
    const graph = await relationshipEngine.loadClanGraph(clanId).catch(() => null);
    const shown = matches.slice(0, MAX_CHOICES);
    const briefs = distinctBriefs(shown, graph);
    const list = briefs.map((brief, index) => `${index + 1}. ${brief}`).join('; ');
    const many = matches.length > MAX_CHOICES;
    return {
        success: true,
        code: 'AMBIGUOUS_PERSON',
        intent: parsed.intent,
        answer: nearMatchAnswer({ subject, candidates: shown, labels: briefs }) || (many
            ? `Có nhiều người khớp với "${subject}", ${shown.length} người gần nhất là: ${list}. Bạn muốn hỏi người nào? (bấm chọn, trả lời số thứ tự hoặc gõ đủ họ tên)`
            : `Có ${shown.length} người khớp với "${subject}": ${list}. Bạn muốn hỏi người nào? (bấm chọn hoặc trả lời số thứ tự)`),
        confidence: 0.5,
        source: 'database',
        planner,
        needsClarification: true,
        reason: 'ambiguous_person',
        subject,
        candidates: shown.map((person, index) => ({ id: person.id, name: personName(person), generation: person.generation || null, birthYear: birthYearOf(person), description: briefs[index] })),
        people: shown.map((person) => ({ id: person.id, name: personName(person) })),
        persistChoice: true, // settleTurnPayload lưu câu chờ: lượt sau bấm nút hoặc trả lời "1" thì trả lời câu gốc
    };
}

async function findMatches({ clanId, names, kinship }) {
    if (kinship) return kinship.status === 'resolved' ? [kinship.person] : (kinship.status === 'ambiguous' && kinship.candidates) || [];
    // Thử mọi cách viết tên ("Ông Bình" và "Bình").
    const found = await memberSearch.resolvePerson({ clanId, names, limit: MAX_CHOICES + 1 });
    return found.status === 'resolved' ? [found.person] : found.candidates || [];
}

async function resolvePersonInfo({ clanId, currentMemberId, names, parsed, planner, turn }) {
    if (!names.length) {
        const self = await relationshipEngine.getPerson(currentMemberId, { clanId });
        return { people: self ? [self] : [] };
    }
    // "Con của Hùng": lựa chọn là một người con, khác với lựa chọn Hùng nào (relatedInfoTarget tự nhận).
    const subject = parsed.relationOf ? `${parsed.relationOf.label} của ${names[0]}` : names[0];
    const isOverview = !parsed.subtype || parsed.subtype === 'overview';
    // Câu có danh xưng ("bà cô Hùng") xét trước: gọi sai vai thì nói đúng vai của người vừa chọn (titledKinSuggestion.js).
    const kinship = await resolveInfoTarget({ clanId, currentMemberId, names, parsed, turn });
    if (kinship?.reply) return { reply: kinship.reply };
    const chosen = await takeChosen(turn, parsed.relationOf ? [subject] : names, { clanId, isOverview });
    if (chosen) return { people: [chosen] };
    const matches = await findMatches({ clanId, names, kinship });
    if (isNear(matches) || (matches.length > 1 && (isOverview || matches.length > MAX_ANSWERED))) {
        return { reply: await askWhichPerson({ clanId, subject, matches, parsed, planner }) };
    }
    return { people: matches };
}

// "Có ai tên X trong họ không?": người khớp tên; chỉ có người gần giống thì hỏi lại, bấm chọn rồi thì trả lời theo người đó.
async function resolveExisting({ clanId, queryName, people, parsed, planner, turn }) {
    const chosen = await takeChosen(turn, [queryName], { clanId, isOverview: true });
    let matches = chosen ? [{ ...chosen, score: 1 }] : memberSearch.findPersonByName(queryName, people);
    if (!matches.length) {
        const found = await memberSearch.resolvePerson({ clanId, names: [queryName] });
        if (found.near) matches = found.candidates;
    }
    return isNear(matches) ? { matches, reply: await askWhichPerson({ clanId, subject: queryName, matches, parsed, planner }) } : { matches };
}

module.exports = { resolvePersonInfo, resolveExisting, distinctBriefs, MAX_CHOICES };
