// Hỏi thông tin một người và "có ai tên X không".
const relationshipEngine = require('../relationshipEngine');
const { resolvePersonInfo, resolveExisting, distinctBriefs } = require('../personInfoTarget');
const { toPositiveId, queryOptional } = require('../chatbotUtils');
const { queryPeopleWithHistory } = require('../peopleHistoryQuery');
const { loadVisiblePeople } = require('../visiblePeople');
const { loadClanContactPattern, redactContactText } = require('../contactText');
const { describePersonBrief } = require('../chatbotFormat');
const { explainResolvedIntent } = require('./explain');
const { formatPersonSummary, displayQueryName, profileFieldsForQuestion, personFieldAnswer } = require('./personText');

function firstEntity(plan) {
    if (Array.isArray(plan?.entities)) return plan.entities.find(Boolean) || null;
    if (plan?.entities && typeof plan.entities === 'object') {
        return plan.entities.name || plan.entities.targetName || plan.entities.personName || null;
    }
    return null;
}

// Vai trò tài khoản gắn với một người trên cây (đồ thị không mang trường này).
async function roleNameOf(personId) {
    const [row] = await queryOptional(
        `SELECT r.role_name AS role_name FROM accounts a JOIN roles r ON r.id = a.role_id
         WHERE a.person_id = ? ORDER BY a.id ASC LIMIT 1`,
        [personId]
    );
    return row?.role_name || null;
}

// Thành viên thường: ghi chú, tiểu sử có thể chứa SĐT/email/địa chỉ; che trước khi trả client, gửi LLM và lưu lịch sử.
async function hideContactsInProfileText(profiles, clanId, viewerPersonId) {
    if (!profiles.length || relationshipEngine.currentTier() !== 'public') return profiles;
    const pattern = await loadClanContactPattern(clanId, viewerPersonId).catch(() => null);
    return profiles.map((person) => ({
        ...person,
        bio: redactContactText(person.bio, pattern),
        note: redactContactText(person.note, pattern),
    }));
}

async function handlePersonInfoIntent({ clanId, currentMemberId, message, parsed, context, planner, turn = null }) {
    const entity = firstEntity(parsed);
    const nameAlternatives = Array.isArray(parsed.entities) ? parsed.entities.filter(Boolean) : (entity ? [].concat(entity) : []);
    const target = await resolvePersonInfo({ clanId, currentMemberId, names: nameAlternatives, parsed, planner, turn });
    if (target.reply) return target.reply; // nhiều người khớp nên hỏi lại, hoặc chưa ghi người thân

    const ids = target.people.map((row) => toPositiveId(row.id)).filter(Boolean);
    const fields = 'id, display_name, first_name, middle_name, surname, gender, generation, branch, birth_date, death_date, is_living, hometown, bio, note';
    const from = `FROM people WHERE clan_id = ? AND id IN (${ids.map(() => '?').join(',')})`;
    const [rawProfiles] = ids.length
        ? await queryPeopleWithHistory((extra) => `SELECT ${fields}${extra} ${from}`, [clanId, ...ids])
        : [[]];
    const profiles = await hideContactsInProfileText(rawProfiles, clanId, currentMemberId);
    const subtype = parsed.subtype || null;
    const resolvedData = { type: 'person_profile', data: profiles, entity: entity || null, subtype };
    const ai = await explainResolvedIntent({
        intent: parsed.intent,
        message,
        resolvedData: { ...resolvedData, data: profiles.map((person) => profileFieldsForQuestion(person, message)) },
        context,
    });

    let graph = null;
    if (profiles.length && (!subtype || subtype === 'overview' || profiles.length > 1)) {
        graph = await relationshipEngine.loadClanGraph(clanId).catch(() => null);
    }
    let fallback = 'Tôi chưa tìm thấy thông tin người này trong gia phả.';
    if (profiles.length === 1) {
        fallback = personFieldAnswer(profiles[0], subtype, graph);
    } else if (profiles.length > 1) {
        // Vài người khớp tên khi hỏi một mục cụ thể: trả lời cho từng người, nói rõ ai là ai để không nhầm.
        const briefs = distinctBriefs(profiles, graph);
        fallback = `Có ${profiles.length} người khớp:\n${profiles.map((person, index) => `${index + 1}. ${briefs[index]} — ${personFieldAnswer(person, subtype, graph)}`).join('\n')}`;
    }

    return {
        success: true,
        intent: parsed.intent,
        answer: ai.explanation || fallback,
        confidence: profiles.length ? (parsed.confidence || 0.75) : 0.35,
        source: 'database',
        planner,
        resolvedData,
        subjectPerson: profiles.length === 1 ? { id: profiles[0].id, name: relationshipEngine.personName(profiles[0]) } : null,
        people: profiles.map((person) => ({ id: person.id, name: relationshipEngine.personName(person) })),
        ai: { plannerUsed: planner?.source === 'llm_planner' && planner.accepted, explanationUsed: ai.aiUsed, llmRejected: ai.llmRejected || null },
    };
}

async function handlePersonExistsIntent({ clanId, parsed, planner, turn = null }) {
    const queryName = [].concat(parsed?.entities?.rawName || firstEntity(parsed))[0];
    // Chỉ người mà người hỏi được thấy (bỏ hồ sơ lưu trữ và người bị ẩn theo quyền); đồ thị lỗi thì coi như không thấy ai.
    const people = await loadVisiblePeople(clanId).catch(() => []);
    const { matches, reply } = await resolveExisting({ clanId, queryName, people, parsed, planner, turn });
    if (reply) return reply;
    const best = matches[0] || null;

    if (!best) {
        return {
            success: true,
            intent: parsed.intent,
            answer: `Không tìm thấy người tên ${displayQueryName(queryName)} trong gia phả hiện tại.`,
            confidence: 0.45,
            source: 'database',
            planner,
            people: [],
        };
    }

    const name = relationshipEngine.personName(best);
    const top = matches.filter((person) => Number(person.score) === Number(best.score));
    let answer;
    if (top.length === 1) {
        answer = `Có. ${name} có trong gia phả.${formatPersonSummary({ ...best, role_name: await roleNameOf(best.id) })}`;
    } else {
        const graph = await relationshipEngine.loadClanGraph(clanId).catch(() => null);
        answer = `Có. Gia phả có ${top.length} người khớp tên này: ${top
            .map((person) => describePersonBrief(graph?.people.get(Number(person.id)) || person, graph, relationshipEngine.personName))
            .join('; ')}.`;
    }
    return {
        success: true,
        intent: parsed.intent,
        answer,
        confidence: Math.min(0.95, Number(best.score || parsed.confidence || 0.8)),
        source: 'database',
        planner,
        person: {
            id: best.id,
            name,
            generation: best.generation || null,
            branch: best.branch || null,
        },
        people: matches.slice(0, 5).map((person) => ({
            id: person.id,
            name: relationshipEngine.personName(person),
            generation: person.generation || null,
            branch: person.branch || null,
            confidence: person.score || null,
        })),
    };
}

module.exports = { handlePersonInfoIntent, handlePersonExistsIntent };
