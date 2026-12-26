// DB giả và người hỏi cho test câu về hồ sơ (quê quán, mệnh, hồ sơ còn thiếu), dùng họ Trần ở scripts/chatbot-e2e/datasetProfile.js.
// Lê Thị Kín (id 20) nối vào cây qua quan hệ visibility = 'managers': thành viên thường không được thấy.
const { createMockDb, mockRes } = require('./helpers.mockDb');
const relationshipEngine = require('../src/modules/chatbot/relationshipEngine');
const parser = require('../src/modules/chatbot/intentParserService');
const { handleExtraIntent, hasExtraIntent } = require('../src/modules/chatbot/intentRegistry');
const { projectPeople } = require('../scripts/chatbot-e2e/projectPeople');

const pick = (defaults) => (id, name, gender, generation, extra = {}) => {
    const parts = name.split(' ');
    return { ...defaults, id, display_name: name, surname: parts[0], middle_name: parts.slice(1, -1).join(' '), first_name: parts[parts.length - 1], gender, generation, ...extra };
};
const DATASET = require('../scripts/chatbot-e2e/datasetProfile')({
    M: 1, F: 2, clan: {},
    person: pick({ is_living: 1, birth_date: null, death_date: null, birth_date_precision: 'exact', death_date_precision: 'exact', death_anniversary_lunar: null }),
    family: (id, father_id, mother_id, extra = {}) => ({ id, father_id, mother_id, relationship_status: 'active', union_type: 'marriage', visibility: 'public', ...extra }),
    child: (family_id, person_id, sort_order) => ({ id: family_id * 100 + person_id, family_id, person_id, sort_order, child_type: 'biological' }),
});

function mockClan(people = DATASET.people) {
    const db = createMockDb(async (sql, params) => {
        if (/AS graph_version$/.test(sql)) return [[]];
        if (/^SELECT \* FROM families WHERE clan_id/.test(sql)) return [DATASET.families];
        if (/^SELECT \* FROM children WHERE family_id IN/.test(sql)) return [DATASET.children];
        if (/FROM people WHERE clan_id = \? AND id IN/.test(sql)) return [projectPeople(sql, people.filter((row) => params.slice(1).map(Number).includes(row.id)))];
        if (/FROM people WHERE id = \?/.test(sql)) return [projectPeople(sql, people.filter((row) => row.id === Number(params[0])))];
        if (/FROM people p/.test(sql)) return [projectPeople(sql, people)];
        return [[]];
    });
    relationshipEngine.clearClanCache(DATASET.clanId);
    return db;
}

// Tra tên đơn giản cho test: khớp đuôi tên trong toàn bộ bảng, kể cả người bị ẩn (handler phải tự chặn).
const resolveByName = (people) => async (res, clanId, intent, names) => people.find((row) => names.some((name) => row.display_name.endsWith(name))) || null;

// Hỏi một câu với DB giả. canSeeSensitive: true = quản lý. Trả { answer, people, payload, parsed, db }.
async function askProfile(question, { canSeeSensitive = false, me = DATASET.me, people = DATASET.people } = {}) {
    const db = mockClan(people);
    const parsed = parser.parse(question);
    if (!hasExtraIntent(parsed.intent)) return { answer: null, people: [], parsed, db };
    const payload = await relationshipEngine.runWithViewer({ canSeeSensitive }, () => handleExtraIntent(parsed.intent, {
        res: mockRes(), resolveNamedPerson: resolveByName(people), clanId: DATASET.clanId, currentMemberId: me, message: question, parsed,
    }));
    return { answer: payload.answer, people: payload.people || [], payload, parsed, db };
}

module.exports = { DATASET, askProfile };
