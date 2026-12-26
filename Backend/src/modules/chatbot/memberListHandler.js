// Danh sách thành viên theo đặc điểm (intents/memberList.js). Đọc đồ thị của đúng dòng họ, đã lọc theo quyền người xem
// (quan hệ nhạy cảm không có trong đồ thị của thành viên thường); chỉ trả tên, năm sinh, tuổi.
const relationshipEngine = require('./relationshipEngine');
const { dateParts, birthYearOf } = require('./chatbotFormat');
const { toNFC } = require('./text/vietnameseText');
const { MAX_NAMES, label, listText } = require('./peopleListText');
const { handleHometownList, describeByPlace } = require('./hometownHandler');
const { vietnamParts } = require('../../shared/utils/vietnamDate');

const ADULT_AGE = 18;

const lower = (value) => toNFC(String(value || '')).toLocaleLowerCase('vi').replace(/\s+/g, ' ').trim();

// Tên gọi (chữ cuối của họ tên) bắt đầu bằng chữ đã hỏi, so đúng dấu.
function byInitial(people, letter) {
    const key = lower(letter);
    const matched = people.filter((person) => lower(person.first_name || String(person.display_name || '').trim().split(/\s+/).pop()).startsWith(key));
    const shown = key.toLocaleUpperCase('vi');
    if (!matched.length) return { answer: `Gia phả chưa ghi ai có tên bắt đầu bằng "${shown}".`, people: [] };
    return { answer: `Gia phả ghi ${matched.length} người có tên bắt đầu bằng "${shown}": ${listText(matched)}.`, people: matched };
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

// Các con ghi trong gia phả của từng người: ruột và nuôi, không tính con riêng của vợ/chồng.
function childrenByParent(graph) {
    const found = new Map();
    for (const [familyId, rows] of graph.childrenByFamily) {
        const family = graph.families.get(Number(familyId));
        const children = rows.filter((row) => row.child_type !== 'step' && graph.people.has(Number(row.person_id)));
        for (const id of [family?.father_id, family?.mother_id].map(Number).filter((id) => graph.people.has(id))) {
            found.set(id, [...(found.get(id) || []), ...children]);
        }
    }
    return found;
}

// Con có thể đang ẩn với thành viên thường: nói rõ phạm vi, không khẳng định là gia phả chưa ghi.
const visibleNote = (graph) => (graph.tier === 'public' ? ' Chỉ tính phần cây bạn được xem.' : '');

// Người từ 18 tuổi, còn sống, chưa ghi con. gender: hỏi riêng con trai (1) hoặc con gái (2), kể trước người đã có con khác giới.
function childless(graph, gender, thisYear) {
    const children = childrenByParent(graph);
    const adults = [...graph.people.values()].filter((person) => Number(person.is_living) === 1
        && birthYearOf(person) && thisYear - birthYearOf(person) >= ADULT_AGE);
    const none = adults.filter((person) => !(children.get(Number(person.id)) || []).length);
    const scope = `từ ${ADULT_AGE} tuổi còn sống`;
    const note = visibleNote(graph);
    if (!gender) {
        if (!none.length) return { answer: `Mọi người ${scope} đều đã được ghi con trong gia phả.${note}`, people: [] };
        return { answer: `Gia phả chưa ghi con của ${none.length} người ${scope}: ${listText(none)}.${note}`, people: none };
    }
    const [what, other] = gender === 1 ? ['con trai', 'con gái'] : ['con gái', 'con trai'];
    const matched = adults.filter((person) => {
        const own = children.get(Number(person.id)) || [];
        return own.length && !own.some((row) => Number(graph.people.get(Number(row.person_id)).gender) === gender);
    });
    const rest = none.length ? ` Ngoài ra ${none.length} người ${scope} chưa ghi con nào.` : '';
    if (!matched.length) return { answer: `Trong những người ${scope}, ai đã ghi con cũng đều có ${what}.${rest}${note}`, people: [] };
    return { answer: `Có ${matched.length} người ${scope} đã ghi ${other} mà chưa ghi ${what}: ${listText(matched)}.${rest}${note}`, people: matched };
}

function adoptiveParents(graph) {
    const matched = [...childrenByParent(graph)].filter(([, rows]) => rows.some((row) => row.child_type === 'adopted')).map(([id]) => graph.people.get(id));
    const note = visibleNote(graph);
    if (!matched.length) return { answer: `Gia phả chưa ghi ai có con nuôi.${note}`, people: [] };
    return { answer: `Gia phả ghi ${matched.length} người có con nuôi: ${listText(matched)}.${note}`, people: matched };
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
    if (entities.kind === 'hometown') return describeByPlace(people, entities.place);
    if (entities.kind === 'adopted') return adoptedOf(graph);
    if (entities.kind === 'longevity') return longevity(people, thisYear);
    if (entities.kind === 'childless') return childless(graph, entities.gender, thisYear);
    if (entities.kind === 'adoptive_parents') return adoptiveParents(graph);
    return unmarried(graph, entities.gender, thisYear);
}

async function handleMemberList(ctx) {
    const { clanId, parsed } = ctx;
    if (parsed.entities.kind === 'hometown') return handleHometownList(ctx); // quê quán: đọc thêm một cột ngoài đồ thị
    const graph = await relationshipEngine.loadClanGraph(clanId);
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
