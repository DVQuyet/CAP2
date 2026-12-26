// Người lớn/nhỏ tuổi nhất trong một đời hoặc một bên nội/ngoại, và đếm nam/nữ theo đời (intents/scopedStats.js).
// Đọc đồ thị đã lọc theo quyền người xem; chỉ trả tên, năm sinh, đời.
const relationshipEngine = require('./relationshipEngine');
const { collectSide, parentOf } = require('./familySideHandler');
const { dateParts, isoDate, formatDateWithPrecision } = require('./chatbotFormat');
const { needsCurrentPersonAnswer } = require('./dataIntentHandlers');
const { toNFC } = require('./text/vietnameseText');
const { vietnamParts } = require('../../shared/utils/vietnamDate');
const SIDE_WORD = { paternal: 'nội', maternal: 'ngoại' };

const hasBirthDate = (person) => Boolean(isoDate(person.birth_date)) && person.birth_date_precision !== 'unknown';

// Hàm thuần: người còn sống đứng đầu/cuối theo ngày sinh trong danh sách.
function rankByAge(people, rank) {
    const living = people.filter((person) => Number(person.is_living) === 1 && hasBirthDate(person));
    living.sort((a, b) => isoDate(a.birth_date).localeCompare(isoDate(b.birth_date)) || a.id - b.id);
    return rank === 'youngest' ? living[living.length - 1] || null : living[0] || null;
}

function describeRank(person, rank, scope) {
    const label = rank === 'youngest' ? 'nhỏ tuổi nhất' : 'lớn tuổi nhất';
    if (!person) return `Gia phả chưa đủ dữ liệu ngày sinh của người còn sống ${scope} để xác định.`;
    const born = formatDateWithPrecision(person.birth_date, person.birth_date_precision || 'exact');
    const generation = person.generation ? `, đời thứ ${person.generation}` : '';
    return `Thành viên còn sống ${label} ${scope} có ghi ngày sinh là ${relationshipEngine.personName(person)} (sinh ${born}${generation}).`;
}

function describeGender(people, gender, generation) {
    const code = gender === 'female' ? 2 : 1;
    const word = gender === 'female' ? 'nữ' : 'nam';
    const matched = people.filter((person) => Number(person.gender) === code);
    const scope = generation ? `Đời thứ ${generation}` : 'Gia phả hiện';
    return `${scope} có ${matched.length} ${word}${generation ? ` trong ${people.length} người được ghi` : ''}.`;
}

const MAX_LISTED = 30;

// Hàm thuần: người sinh trong một năm, hoặc trong một tháng (chỉ tính ngày sinh ghi đủ ngày).
function bornIn(people, { birthYear, birthMonth, living }) {
    return people.filter((person) => {
        if (living !== undefined && Number(person.is_living) !== Number(living)) return false;
        const parts = person.birth_date_precision === 'unknown' ? null : dateParts(person.birth_date);
        if (!parts) return false;
        if (birthYear) return parts.year === birthYear;
        return person.birth_date_precision !== 'year' && parts.month === birthMonth;
    }).sort((a, b) => isoDate(a.birth_date).localeCompare(isoDate(b.birth_date)) || a.id - b.id);
}

function describeBornIn(people, { birthYear, birthMonth, living }) {
    const state = living === undefined ? '' : living ? ' còn sống' : ' đã mất';
    const when = `${birthYear ? `năm ${birthYear}` : `tháng ${birthMonth}`}${state}`;
    if (!people.length) return `Gia phả chưa ghi ai sinh ${when}.`;
    const listed = people.slice(0, MAX_LISTED).map((person) => {
        const notes = [birthMonth ? formatDateWithPrecision(person.birth_date, person.birth_date_precision || 'exact') : null, Number(person.is_living) === 0 ? 'đã mất' : null].filter(Boolean);
        return `${relationshipEngine.personName(person)}${notes.length ? ` (${notes.join(', ')})` : ''}`;
    });
    const rest = people.length - listed.length;
    return `Có ${people.length} người sinh ${when} theo gia phả: ${listed.join(', ')}${rest > 0 ? ` và ${rest} người khác` : ''}.`;
}

async function handleBornIn({ clanId, parsed }) {
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const people = bornIn([...graph.people.values()], parsed.entities);
    return {
        success: true,
        intent: parsed.intent,
        answer: describeBornIn(people, parsed.entities),
        confidence: parsed.confidence || 0.88,
        people: people.slice(0, MAX_LISTED).map((person) => ({ id: person.id, name: relationshipEngine.personName(person) })),
    };
}

const surnameOf = (person) => toNFC(person.surname || String(person.display_name || '').trim().split(/\s+/)[0] || '').toLocaleLowerCase('vi');

// Hàm thuần: đếm người theo họ ghi trong gia phả.
function describeSurname(people, surname) {
    const key = toNFC(surname).toLocaleLowerCase('vi');
    const matched = people.filter((person) => surnameOf(person) === key);
    const title = `${key.charAt(0).toLocaleUpperCase('vi')}${key.slice(1)}`;
    return `Gia phả ghi ${matched.length} người họ ${title} trong tổng số ${people.length} thành viên.`;
}

// Hàm thuần: tuổi trung bình của người còn sống, hoặc tuổi thọ trung bình của người đã mất có đủ năm sinh, năm mất.
function describeAverage(people, average, { generation, thisYear }) {
    const yearOf = (value, precision) => (precision === 'unknown' ? null : dateParts(value)?.year || null);
    const lifespan = average === 'lifespan';
    const group = people.filter((person) => (Number(person.is_living) === 1) !== lifespan);
    const ages = group.map((person) => {
        const born = yearOf(person.birth_date, person.birth_date_precision);
        const end = lifespan ? yearOf(person.death_date, person.death_date_precision) : thisYear;
        return born && end ? end - born : null;
    }).filter((age) => age !== null && age >= 0);
    const who = `${lifespan ? 'người đã mất' : 'người còn sống'}${generation ? ` đời thứ ${generation}` : ''}`;
    if (!ages.length) return `Gia phả chưa đủ dữ liệu ngày sinh${lifespan ? ', ngày mất' : ''} của ${who} để tính trung bình.`;
    const mean = Math.round(ages.reduce((sum, age) => sum + age, 0) / ages.length);
    return `${lifespan ? 'Tuổi thọ' : 'Tuổi'} trung bình của ${who} khoảng ${mean} tuổi, tính theo năm trên ${ages.length}/${group.length} người có đủ dữ liệu.`;
}

async function handleClanNumbers({ clanId, parsed }) {
    const { surname, average, generation } = parsed.entities;
    const graph = await relationshipEngine.loadClanGraph(clanId);
    let people = [...graph.people.values()];
    if (generation) people = people.filter((person) => Number(person.generation) === generation);
    const answer = surname ? describeSurname(people, surname) : describeAverage(people, average, { generation, thisYear: vietnamParts().year });
    return { success: true, intent: parsed.intent, answer, confidence: parsed.confidence || 0.88, people: [] };
}

async function handleScopedStats({ clanId, currentMemberId, parsed }) {
    const { intent } = parsed;
    const { rank, side, generation, gender, birthYear, birthMonth } = parsed.entities || {};
    if (birthYear || birthMonth) return handleBornIn({ clanId, parsed });
    if (parsed.entities.surname || parsed.entities.average) return handleClanNumbers({ clanId, parsed });
    if (side && !currentMemberId) return { success: true, intent, answer: needsCurrentPersonAnswer(), confidence: 0.2, needsPersonSelection: true };
    const graph = await relationshipEngine.loadClanGraph(clanId);
    let people = [...graph.people.values()];
    let scope = 'trong họ';
    if (side) {
        const meId = Number(currentMemberId);
        const parent = graph.people.has(meId) ? parentOf(graph, meId, side) : null;
        if (!parent) {
            return { success: true, intent, answer: `Gia phả chưa ghi ${side === 'paternal' ? 'cha' : 'mẹ'} của bạn nên tôi chưa xác định được bên ${SIDE_WORD[side]}.`, confidence: 0.4, people: [] };
        }
        people = collectSide(graph, meId, side).flatMap((group) => group.people);
        scope = `bên ${SIDE_WORD[side]} của bạn`;
    }
    if (generation) {
        people = people.filter((person) => Number(person.generation) === generation);
        scope = side ? `${scope}, đời thứ ${generation},` : `ở đời thứ ${generation}`;
    }
    const top = rank ? rankByAge(people, rank) : null;
    return {
        success: true,
        intent,
        answer: rank ? describeRank(top, rank, scope) : describeGender(people, gender, generation),
        confidence: parsed.confidence || 0.88,
        people: top ? [{ id: top.id, name: relationshipEngine.personName(top) }] : [],
    };
}

module.exports = { handleScopedStats, rankByAge, describeRank, describeGender, bornIn, describeBornIn, describeSurname, describeAverage };
