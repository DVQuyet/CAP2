// Hồ sơ một người còn thiếu gì, và những ai chưa ghi cha mẹ trên cây (intents/profileGaps.js).
// Chỉ dùng phần cây mà người hỏi được thấy; không đọc, không nhắc tới thông tin liên hệ.
const relationshipEngine = require('./relationshipEngine');
const { relativesOf, birthYearOf } = require('./chatbotFormat');
const { computeClanFounders } = require('./handlers/generationHandlers');
const { FIELDS, hintFor } = require('./missingInfoHandler');
const { loadPeopleFields } = require('./peopleFields.repository');
const { loadAskedPerson, peopleRefs } = require('./askedPerson');

const MAX_LISTED = 10;
const FEMALE = 2;
const PERSON_FIELDS = ['birth', 'hometown', 'photo', 'death', 'anniversary'];
const SELF_EDITABLE = ['birth', 'hometown', 'photo']; // sửa được ở trang Hồ sơ cá nhân
// Cha hoặc mẹ có thể đang ẩn với thành viên thường: nói rõ phạm vi để không khẳng định sai là gia phả chưa ghi.
const VISIBLE_ONLY = 'Chỉ tính phần cây bạn được xem.';
const { personName } = relationshipEngine;

function parentsOf(graph, id) {
    const { father, mother, adoptiveParents } = relativesOf(graph, id);
    const isMother = (person) => Number(person.gender) === FEMALE;
    return { father: Boolean(father || adoptiveParents.some((person) => !isMother(person))), mother: Boolean(mother || adoptiveParents.some(isMother)) };
}

// Hàm thuần: xếp từng người vào nhóm. founders: đời đầu, không có đời trước trên cây. inLaws: dâu, rể, cha mẹ thường ghi ở gia phả họ mình.
function classifyParents(graph) {
    const { founders: roots, firstGeneration } = computeClanFounders(graph);
    const known = new Map([...graph.people.keys()].map((id) => [id, parentsOf(graph, id)]));
    const hasAny = (id) => Boolean(known.get(id)?.father || known.get(id)?.mother);
    // Gia phả chưa ghi số đời thì đời đầu là những người không có cha mẹ mà có con (generationHandlers.js).
    const rootIds = new Set(roots.map((person) => Number(person.id)));
    const isFirst = (person) => (firstGeneration === null ? rootIds.has(Number(person.id)) : Number(person.generation) === firstGeneration);
    const groups = { founders: [], inLaws: [], neither: [], noFather: [], noMother: [], complete: [] };
    for (const [id, person] of graph.people) {
        const { father, mother } = known.get(id);
        const marriedIn = () => relativesOf(graph, id).spouses.some((spouse) => hasAny(Number(spouse.id)) || isFirst(spouse));
        if (father && mother) groups.complete.push(person);
        else if (father) groups.noMother.push(person);
        else if (mother) groups.noFather.push(person);
        else if (isFirst(person)) groups.founders.push(person);
        else if (marriedIn()) groups.inLaws.push(person);
        else groups.neither.push(person);
    }
    return groups;
}

const byGeneration = (left, right) => (Number(left.generation) || 999) - (Number(right.generation) || 999) || Number(left.id) - Number(right.id);

function namesOf(people) {
    const rest = people.length - MAX_LISTED;
    const names = people.slice(0, MAX_LISTED).map((person) => {
        const notes = [person.generation ? `đời ${person.generation}` : null, birthYearOf(person) ? `sinh ${birthYearOf(person)}` : null].filter(Boolean);
        return `${personName(person)}${notes.length ? ` (${notes.join(', ')})` : ''}`;
    });
    return `${names.join(', ')}${rest > 0 ? ` và ${rest} người khác` : ''}`;
}

function scopeNote({ founders, inLaws }) {
    const parts = [
        founders.length ? `${founders.length} người đời đầu (thủy tổ, không có đời trước trên cây)` : null,
        inLaws.length ? `${inLaws.length} người là dâu, rể (cha mẹ thường ghi ở gia phả họ mình)` : null,
    ].filter(Boolean);
    return parts.length ? ` Cách tính: không kể ${parts.join(' và ')}.` : '';
}

const SIDES = {
    both: { what: 'cha hoặc mẹ', groups: [['neither', 'Chưa ghi cả cha lẫn mẹ'], ['noMother', 'Mới ghi cha, chưa ghi mẹ'], ['noFather', 'Mới ghi mẹ, chưa ghi cha']] },
    father: { what: 'cha', groups: [['neither', 'Chưa ghi cả cha lẫn mẹ'], ['noFather', 'Mới ghi mẹ, chưa ghi cha']] },
    mother: { what: 'mẹ', groups: [['neither', 'Chưa ghi cả cha lẫn mẹ'], ['noMother', 'Mới ghi cha, chưa ghi mẹ']] },
};

// Hàm thuần: { answer, people }.
function describeMissingParents(graph, side = 'both', canEdit = false) {
    const groups = classifyParents(graph);
    const { what, groups: wanted } = SIDES[side];
    const considered = graph.people.size - groups.founders.length - groups.inLaws.length;
    const rows = wanted.map(([key, title]) => ({ title, people: [...groups[key]].sort(byGeneration) })).filter((row) => row.people.length);
    const total = rows.reduce((sum, row) => sum + row.people.length, 0);
    if (!considered) return { answer: `Trên cây chưa có ai thuộc diện phải ghi ${what}.${scopeNote(groups)}`, people: [] };
    if (!total) return { answer: `Cả ${considered} người trên cây đều đã ghi ${side === 'both' ? 'cha và mẹ' : what}.${scopeNote(groups)}`, people: [] };
    const lines = rows.map((row) => `${row.title}: ${namesOf(row.people)}.`);
    return {
        answer: `Có ${total} trong ${considered} người trên cây chưa ghi ${what}. ${lines.join(' ')}${scopeNote(groups)} ${hintFor(canEdit)}`,
        people: rows.flatMap((row) => row.people.slice(0, MAX_LISTED)),
    };
}

async function handleMissingParents({ clanId, parsed }) {
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const canEdit = relationshipEngine.currentTier() !== 'public';
    const { answer, people } = describeMissingParents(graph, parsed.entities.side, canEdit);
    return { success: true, intent: parsed.intent, answer: canEdit ? answer : `${answer} ${VISIBLE_ONLY}`, confidence: parsed.confidence || 0.86, people: peopleRefs(people) };
}

function missingParentText(graph, person) {
    const groups = classifyParents(graph);
    const isIn = (key) => groups[key].some((item) => Number(item.id) === Number(person.id));
    if (isIn('neither')) return 'tên cha mẹ';
    if (isIn('noFather')) return 'tên cha';
    return isIn('noMother') ? 'tên mẹ' : null;
}

function howToFill({ self, fields, parent, canEdit }) {
    const editable = fields.filter((field) => SELF_EDITABLE.includes(field)).map((field) => FIELDS[field].label);
    const rest = [...fields.filter((field) => !SELF_EDITABLE.includes(field)).map((field) => FIELDS[field].label), parent].filter(Boolean);
    const onTree = (what) => (canEdit ? `Bạn mở cây gia phả để bổ sung ${what}.` : `Bạn báo người quản lý dòng họ bổ sung ${what}.`);
    if (!self) return onTree('giúp');
    return [editable.length ? `Bạn mở trang Hồ sơ cá nhân để bổ sung ${editable.join(', ')}.` : null, rest.length ? onTree(rest.join(', ')) : null].filter(Boolean).join(' ');
}

// Hàm thuần: người này còn thiếu gì. person đã có thêm cột quê quán, ảnh.
function describePersonGaps(graph, person, { self = false, canEdit = false } = {}) {
    const who = self ? `Hồ sơ của bạn (${personName(person)})` : `Hồ sơ của ${personName(person)}`;
    const fields = PERSON_FIELDS.filter((field) => (!FIELDS[field].applies || FIELDS[field].applies(person)) && FIELDS[field].missing(person));
    const parent = missingParentText(graph, person);
    const partial = birthYearOf(person) && !['exact', undefined, null].includes(person.birth_date_precision) ? ' Ngày sinh mới ghi năm hoặc ước chừng, nên ghi đủ ngày tháng.' : '';
    const missing = [...fields.map((field) => FIELDS[field].label), parent].filter(Boolean);
    if (!missing.length) return `${who} trên cây đã có ngày sinh, quê quán, ảnh${Number(person.is_living) === 0 ? ', ngày mất, ngày giỗ' : ''}${graph.people.has(Number(person.id)) ? '; phần cha mẹ không thiếu' : ''}.${partial}`;
    return `${who} trên cây còn thiếu: ${missing.join(', ')}.${partial} ${howToFill({ self, fields, parent, canEdit })}${parent && !canEdit ? ` ${VISIBLE_ONLY}` : ''}`;
}

async function handlePersonGaps(ctx) {
    const { clanId, parsed } = ctx;
    const side = parsed.entities.person;
    const asked = await loadAskedPerson(ctx, side);
    if (!asked.person) return asked.payload;
    const { person, graph } = asked;
    const columns = PERSON_FIELDS.flatMap((field) => FIELDS[field].columns || []);
    const extra = await loadPeopleFields(clanId, [Number(person.id)], columns);
    const answer = describePersonGaps(graph, { ...person, ...extra.get(Number(person.id)) }, { self: side.self, canEdit: relationshipEngine.currentTier() !== 'public' });
    return { success: true, intent: parsed.intent, answer, confidence: parsed.confidence || 0.86, people: peopleRefs([person]) };
}

module.exports = { handleMissingParents, handlePersonGaps, describeMissingParents, describePersonGaps, classifyParents };
