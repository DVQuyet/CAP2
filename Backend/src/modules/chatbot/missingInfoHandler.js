// Hồ sơ còn thiếu ngày sinh, ảnh, ngày giỗ, quê quán (intents/missingInfo.js). Chỉ tính người mà người hỏi thấy trên cây;
// trả số lượng và tối đa 10 tên. Không đọc, không nhắc tới thông tin liên hệ.
const relationshipEngine = require('./relationshipEngine');
const { birthYearOf, dateParts } = require('./chatbotFormat');
const { anniversaryOf } = require('./anniversaryDates');
const { buildClarification } = require('./clarificationService');
const { loadVisiblePeople } = require('./visiblePeople');
const { loadPeopleFields } = require('./peopleFields.repository');
const { peopleRefs } = require('./askedPerson');

const MAX_LISTED = 10;
const deceased = (person) => person.is_living !== null && person.is_living !== undefined && Number(person.is_living) === 0;
const blank = (value) => !String(value ?? '').trim();

// label: phần còn thiếu, dùng trong câu; applies: người thuộc diện xét; columns: cột phải đọc thêm ngoài đồ thị.
const FIELDS = {
    birth: { label: 'ngày sinh', missing: (person) => !birthYearOf(person) },
    birth_year: { label: 'năm sinh', missing: (person) => !birthYearOf(person) },
    photo: { label: 'ảnh', columns: ['avatar_url', 'avatar_media_id'], missing: (person) => blank(person.avatar_url) && !person.avatar_media_id },
    hometown: { label: 'quê quán', columns: ['hometown'], missing: (person) => blank(person.hometown) },
    death: { label: 'ngày mất', applies: deceased, missing: (person) => !dateParts(person.death_date) || person.death_date_precision === 'unknown' },
    anniversary: { label: 'ngày giỗ', applies: deceased, missing: (person) => !anniversaryOf(person) },
};
const OVERVIEW_FIELDS = ['birth', 'hometown', 'anniversary', 'photo'];

const lacks = (person, field) => (!FIELDS[field].applies || FIELDS[field].applies(person)) && FIELDS[field].missing(person);
const byGeneration = (a, b) => (Number(a.generation) || 999) - (Number(b.generation) || 999) || a.id - b.id;
const label = (person, extra = null) => {
    const notes = [person.generation ? `đời ${person.generation}` : null, extra].filter(Boolean);
    return `${relationshipEngine.personName(person)}${notes.length ? ` (${notes.join(', ')})` : ''}`;
};
const moreText = (total) => (total > MAX_LISTED ? ` và ${total - MAX_LISTED} người khác` : '');

function hintFor(canEdit) {
    return canEdit ? 'Bạn mở cây gia phả, bấm vào từng người để bổ sung.' : 'Bạn có thể mở cây gia phả để xem từng người và báo người quản lý dòng họ bổ sung.';
}

function partialBirthNote(people) {
    const partial = people.filter((person) => birthYearOf(person) && !['exact', undefined, null].includes(person.birth_date_precision)).length;
    return partial ? ` Ngoài ra có ${partial} người chỉ ghi năm sinh hoặc ngày sinh ước chừng.` : '';
}

// Hàm thuần: người thiếu một mục. deceasedOnly: câu hỏi nói rõ "đã mất" nên chỉ xét người đã mất.
function describeField(people, field, canEdit = false, deceasedOnly = false) {
    const { label: what, applies = deceasedOnly ? deceased : null } = FIELDS[field];
    const group = applies ? people.filter(applies) : people;
    const who = applies ? 'người đã mất' : 'người trên cây';
    const matched = group.filter(FIELDS[field].missing).sort(byGeneration);
    const partial = field === 'birth' ? partialBirthNote(group) : '';
    if (!group.length) return { answer: `Gia phả chưa ghi ai đã mất nên không có hồ sơ nào thiếu ${what}.`, people: [] };
    if (!matched.length) return { answer: `Cả ${group.length} ${who} đều đã có ${what}.${partial}`, people: [] };
    const explain = field === 'anniversary' ? ' (chưa ghi ngày giỗ âm lịch, cũng chưa có ngày mất đầy đủ để tính)' : '';
    const names = matched.slice(0, MAX_LISTED).map((person) => label(person)).join(', ');
    return {
        answer: `Có ${matched.length} trong ${group.length} ${who} chưa có ${what}${explain}: ${names}${moreText(matched.length)}.${partial} ${hintFor(canEdit)}`,
        people: matched.slice(0, MAX_LISTED),
    };
}

// Hàm thuần: tổng hợp mọi mục, kể trước người thiếu nhiều mục nhất.
function describeOverview(everyone, canEdit = false, deceasedOnly = false) {
    const people = deceasedOnly ? everyone.filter(deceased) : everyone;
    const who = deceasedOnly ? 'hồ sơ người đã mất' : 'hồ sơ trên cây';
    if (deceasedOnly && !people.length) return { answer: 'Gia phả chưa ghi ai đã mất.', people: [] };
    const rows = people.map((person) => ({ person, fields: OVERVIEW_FIELDS.filter((field) => lacks(person, field)) })).filter((row) => row.fields.length);
    if (!rows.length) return { answer: `Cả ${people.length} ${deceasedOnly ? 'người đã mất' : 'người trên cây'} đều đã có ngày sinh, quê quán, ảnh; người đã mất đều có ngày giỗ.`, people: [] };
    rows.sort((a, b) => b.fields.length - a.fields.length || byGeneration(a.person, b.person));
    const counts = OVERVIEW_FIELDS.map((field) => [FIELDS[field].label, rows.filter((row) => row.fields.includes(field)).length])
        .filter(([, count]) => count).map(([what, count]) => `${count} người chưa có ${what}`);
    const listed = rows.slice(0, MAX_LISTED);
    const names = listed.map(({ person, fields }) => label(person, `thiếu ${fields.map((field) => FIELDS[field].label).join(', ')}`));
    return {
        answer: `Có ${rows.length} trong ${people.length} ${who} còn thiếu thông tin: ${counts.join(', ')}. ${rows.length > MAX_LISTED ? 'Thiếu nhiều nhất' : 'Gồm'}: ${names.join('; ')}${moreText(rows.length)}. ${hintFor(canEdit)}`,
        people: listed.map((row) => row.person),
    };
}

// "ai chua co anh" gõ không dấu: hỏi lại; chọn "1" hoặc bấm gợi ý thì lượt sau trả lời câu có dấu.
function askPhoto(parsed) {
    const question = parsed.entities.deceasedOnly ? 'Những ai đã mất mà chưa có ảnh trong hồ sơ?' : 'Những ai chưa có ảnh trong hồ sơ?';
    return {
        success: true,
        intent: parsed.intent,
        answer: 'Câu gõ không dấu nên tôi chưa rõ "anh" là ảnh hay người anh. Nếu bạn hỏi ai chưa có ảnh trong hồ sơ, hãy trả lời "1" hoặc bấm gợi ý bên dưới.',
        confidence: 0.4,
        people: [],
        needsClarification: true,
        suggestions: [{ type: 'quick_question', text: question }],
        clarification: buildClarification({ kind: 'ambiguous_term', question: 'Bạn muốn hỏi về ảnh trong hồ sơ?', options: [{ id: 1, label: 'Ảnh trong hồ sơ', hint: null }] }),
    };
}

async function handleMissingInfo({ clanId, parsed }) {
    const { field, unsure, deceasedOnly } = parsed.entities;
    if (unsure) return askPhoto(parsed);
    const visible = await loadVisiblePeople(clanId);
    const columns = field === 'any' ? OVERVIEW_FIELDS.flatMap((name) => FIELDS[name].columns || []) : FIELDS[field].columns || [];
    const extra = columns.length ? await loadPeopleFields(clanId, visible.map((person) => Number(person.id)), columns) : new Map();
    const people = visible.map((person) => ({ ...person, ...extra.get(Number(person.id)) }));
    const canEdit = relationshipEngine.currentTier() !== 'public';
    const result = field === 'any' ? describeOverview(people, canEdit, deceasedOnly) : describeField(people, field, canEdit, deceasedOnly);
    return { success: true, intent: parsed.intent, answer: result.answer, confidence: parsed.confidence || 0.86, people: peopleRefs(result.people, MAX_LISTED) };
}

module.exports = { handleMissingInfo, describeField, describeOverview, FIELDS, hintFor };
