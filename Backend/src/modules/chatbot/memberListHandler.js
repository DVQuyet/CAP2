// Danh sách thành viên theo đặc điểm (intents/memberList.js). Đọc đồ thị của đúng dòng họ, đã lọc theo quyền người xem
// (quan hệ nhạy cảm không có trong đồ thị của thành viên thường); chỉ trả tên, năm sinh, tuổi.
const relationshipEngine = require('./relationshipEngine');
const { dateParts, birthYearOf } = require('./chatbotFormat');
const { toNFC, stripAll } = require('./text/vietnameseText');
const db = require('../../config/db');
const { vietnamParts } = require('../../shared/utils/vietnamDate');
const MAX_NAMES = 30;
const ADULT_AGE = 18;

const label = (person) => {
    const year = birthYearOf(person);
    return `${relationshipEngine.personName(person)}${year ? ` (${year})` : ''}`;
};

function listText(people) {
    const sorted = people.slice().sort((a, b) => (birthYearOf(a) || 9999) - (birthYearOf(b) || 9999) || a.id - b.id);
    const rest = sorted.length - MAX_NAMES;
    return `${sorted.slice(0, MAX_NAMES).map(label).join(', ')}${rest > 0 ? ` và ${rest} người khác` : ''}`;
}

const lower = (value) => toNFC(String(value || '')).toLocaleLowerCase('vi').replace(/\s+/g, ' ').trim();

// Tên gọi (chữ cuối của họ tên) bắt đầu bằng chữ đã hỏi, so đúng dấu.
function byInitial(people, letter) {
    const key = lower(letter);
    const matched = people.filter((person) => lower(person.first_name || String(person.display_name || '').trim().split(/\s+/).pop()).startsWith(key));
    const shown = key.toLocaleUpperCase('vi');
    if (!matched.length) return { answer: `Gia phả chưa ghi ai có tên bắt đầu bằng "${shown}".`, people: [] };
    return { answer: `Gia phả ghi ${matched.length} người có tên bắt đầu bằng "${shown}": ${listText(matched)}.`, people: matched };
}

// Người gõ không dấu ("ha tinh") thì so không dấu; gõ có dấu thì so đúng dấu.
function byHometown(people, place) {
    const typed = lower(place);
    const plain = stripAll(typed) === typed;
    const norm = (value) => (plain ? stripAll(lower(value)) : lower(value));
    const matched = people.filter((person) => norm(person.hometown).includes(typed));
    if (!matched.length) return { answer: `Gia phả chưa ghi ai có quê quán ở "${place}".`, people: [] };
    return { answer: `Gia phả ghi ${matched.length} người có quê quán ở "${place}": ${listText(matched)}.`, people: matched };
}

function adoptedOf(graph) {
    const ids = new Set();
    for (const rows of graph.childrenByFamily.values()) {
        rows.filter((row) => row.child_type === 'adopted').forEach((row) => ids.add(Number(row.person_id)));
    }
    const matched = [...ids].map((id) => graph.people.get(id)).filter(Boolean);
    if (!matched.length) return { answer: 'Gia phả chưa ghi ai là con nuôi.', people: [] };
    return { answer: `Gia phả ghi ${matched.length} người là con nuôi: ${listText(matched)}.`, people: matched };
}

// Tuổi tính theo năm; người đã mất thiếu năm mất thì không tính.
function ageOfLife(person, thisYear) {
    const born = birthYearOf(person);
    const living = Number(person.is_living) === 1;
    const end = living ? thisYear : person.death_date_precision === 'unknown' ? null : dateParts(person.death_date)?.year;
    return born && end && end >= born ? end - born : null;
}

function longevity(people, thisYear) {
    const aged = people.map((person) => ({ person, age: ageOfLife(person, thisYear), living: Number(person.is_living) === 1 }))
        .filter((item) => item.age !== null);
    const best = (living) => aged.filter((item) => item.living === living).sort((a, b) => b.age - a.age || a.person.id - b.person.id)[0];
    const dead = best(false);
    const alive = best(true);
    const parts = [
        dead ? `Trong những người đã mất, thọ nhất là ${label(dead.person)}, ${dead.age} tuổi.` : null,
        alive ? `Người còn sống cao tuổi nhất là ${label(alive.person)}, ${alive.age} tuổi.` : null,
    ].filter(Boolean);
    if (!parts.length) return { answer: 'Gia phả chưa đủ năm sinh, năm mất để xác định người thọ nhất.', people: [] };
    return { answer: `${parts.join(' ')} (Tính theo năm, chỉ gồm người có đủ dữ liệu.)`, people: [dead, alive].filter(Boolean).map((item) => item.person) };
}

// Người từ 18 tuổi (theo năm sinh), còn sống, gia phả chưa ghi vợ/chồng.
function unmarried(graph, gender, thisYear) {
    const married = new Set();
    for (const family of graph.families.values()) {
        if (family.father_id && family.mother_id) [family.father_id, family.mother_id].forEach((id) => married.add(Number(id)));
    }
    const adults = [...graph.people.values()].filter((person) => Number(person.is_living) === 1
        && birthYearOf(person) && thisYear - birthYearOf(person) >= ADULT_AGE
        && (!gender || Number(person.gender) === gender));
    const matched = adults.filter((person) => !married.has(Number(person.id)));
    const what = gender === 1 ? 'vợ' : gender === 2 ? 'chồng' : 'vợ/chồng';
    const who = gender === 1 ? 'nam' : gender === 2 ? 'nữ' : 'người';
    if (!matched.length) return { answer: `Mọi ${who} từ ${ADULT_AGE} tuổi còn sống đều đã được ghi ${what} trong gia phả.`, people: [] };
    return { answer: `Gia phả chưa ghi ${what} của ${matched.length} ${who} từ ${ADULT_AGE} tuổi còn sống: ${listText(matched)}.`, people: matched };
}

function describeMemberList(graph, entities, thisYear) {
    const people = [...graph.people.values()];
    if (entities.kind === 'initial') return byInitial(people, entities.letter);
    if (entities.kind === 'hometown') return byHometown(people, entities.place);
    if (entities.kind === 'adopted') return adoptedOf(graph);
    if (entities.kind === 'longevity') return longevity(people, thisYear);
    return unmarried(graph, entities.gender, thisYear);
}

async function handleMemberList({ clanId, parsed }) {
    const graph = await relationshipEngine.loadClanGraph(clanId);
    // Đồ thị quan hệ không mang quê quán: đọc thêm cột đó, chỉ ghép vào người có trong đồ thị (đã bỏ người lưu trữ).
    if (parsed.entities.kind === 'hometown') {
        const ids = [...graph.people.keys()];
        const [rows] = ids.length
            ? await db.query(`SELECT id, hometown FROM people WHERE clan_id = ? AND id IN (${ids.map(() => '?').join(',')})`, [clanId, ...ids])
            : [[]];
        const hometowns = new Map(rows.map((row) => [Number(row.id), row.hometown]));
        const people = new Map([...graph.people].map(([id, person]) => [id, { ...person, hometown: hometowns.get(Number(id)) }]));
        return reply(parsed, describeMemberList({ ...graph, people }, parsed.entities, vietnamParts().year));
    }
    return reply(parsed, describeMemberList(graph, parsed.entities, vietnamParts().year));
}

function reply(parsed, result) {
    return {
        success: true,
        intent: parsed.intent,
        answer: result.answer,
        confidence: parsed.confidence || 0.86,
        people: result.people.slice(0, MAX_NAMES).map((person) => ({ id: person.id, name: relationshipEngine.personName(person) })),
    };
}

module.exports = { handleMemberList, describeMemberList };
