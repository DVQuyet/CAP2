// Liệt kê người còn sống theo tuổi (intents/ageList.js). Dùng đồ thị của đúng dòng họ, đã lọc theo quyền người xem;
// chỉ trả tên và năm sinh.
const relationshipEngine = require('./relationshipEngine');
const { dateParts, isoDate, ageOf, birthYearOf } = require('./chatbotFormat');
const { needsCurrentPersonAnswer } = require('./dataIntentHandlers');
const { canChiOf, canChiName } = require('./zodiacHandler');
const { lunarBirthYear } = require('./lunarBirthYear');
const { vietnamParts } = require('../../shared/utils/vietnamDate');

const MAX_LISTED = 30;
const BRANCHES = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];
const solarToLunar = (iso) => require('../calendar/calendar.controller').solarIsoToLunar(iso);

// Chỉ biết năm (hoặc tháng có Tết) thì tạm tính theo năm dương đã ghi, không bỏ người đó khỏi danh sách.
const lunarYearOf = (person, toLunar) => lunarBirthYear(person, toLunar) || dateParts(person.birth_date).year;

function matcherOf(filter, { reference, now, toLunar }) {
    const age = (person) => ageOf(person, now)?.age;
    const thisYear = vietnamParts(now).year;
    switch (filter.type) {
    case 'over': return (person) => (filter.inclusive ? age(person) >= filter.value : age(person) > filter.value);
    case 'under': return (person) => age(person) < filter.value;
    case 'turning': return (person) => thisYear - birthYearOf(person) === filter.value;
    case 'zodiac': return (person) => (lunarYearOf(person, toLunar) + 8) % 12 === filter.branch;
    case 'same_branch': return (person) => (lunarYearOf(person, toLunar) - lunarYearOf(reference, toLunar)) % 12 === 0;
    case 'same_year': return (person) => birthYearOf(person) === birthYearOf(reference);
    case 'older': return (person) => birthYearOf(person) < birthYearOf(reference);
    default: return (person) => birthYearOf(person) > birthYearOf(reference);
    }
}

function headingOf(filter, { reference, now, self, toLunar }) {
    const who = self ? 'bạn' : reference && relationshipEngine.personName(reference);
    const from = reference ? ` (sinh ${birthYearOf(reference)})` : '';
    switch (filter.type) {
    case 'over': return `${filter.inclusive ? 'từ' : 'trên'} ${filter.value} tuổi${filter.inclusive ? ' trở lên' : ''}`;
    case 'under': return `dưới ${filter.value} tuổi`;
    case 'turning': return `tròn ${filter.value} tuổi trong năm ${vietnamParts(now).year} (tính theo năm sinh)`;
    case 'zodiac': return `tuổi ${BRANCHES[filter.branch]}`;
    case 'same_branch': return `cùng con giáp với ${who} (tuổi ${canChiName(lunarYearOf(reference, toLunar))})`;
    case 'same_year': return `cùng năm sinh với ${who}${from}`;
    case 'older': return `lớn tuổi hơn ${who}${from}`;
    default: return `nhỏ tuổi hơn ${who}${from}`;
    }
}

// Hàm thuần: { answer, people } từ danh sách người trong đồ thị.
function describeAgeList(allPeople, filter, { reference = null, self = false, now = new Date(), toLunar = solarToLunar } = {}) {
    if (reference && !birthYearOf(reference)) {
        return { answer: `Gia phả chưa ghi ngày sinh của ${self ? 'bạn' : relationshipEngine.personName(reference)} nên tôi chưa so được tuổi.`, people: [] };
    }
    const living = allPeople.filter((person) => Number(person.is_living) === 1 && Number(person.id) !== Number(reference?.id));
    const dated = living.filter((person) => birthYearOf(person));
    const matches = matcherOf(filter, { reference, now, toLunar });
    const people = dated.filter(matches).sort((a, b) => isoDate(a.birth_date).localeCompare(isoDate(b.birth_date)) || a.id - b.id);
    const missing = living.length - dated.length;
    const note = missing ? ` (${missing} người còn sống chưa ghi ngày sinh nên không tính được.)` : '';
    const heading = headingOf(filter, { reference, now, self, toLunar });
    if (!people.length) return { answer: `Theo gia phả, hiện không có người còn sống nào ${heading}.${note}`, people };
    const listed = people.slice(0, MAX_LISTED).map((person) => {
        const zodiac = filter.type === 'zodiac' || filter.type === 'same_branch' ? `, ${canChiOf(lunarYearOf(person, toLunar)).split(' (')[0]}` : '';
        return `${relationshipEngine.personName(person)} (sinh ${birthYearOf(person)}${zodiac})`;
    });
    const rest = people.length - listed.length;
    return { answer: `Theo gia phả, có ${people.length} người còn sống ${heading}: ${listed.join(', ')}${rest > 0 ? ` và ${rest} người khác` : ''}.${note}`, people };
}

async function handleAgeList({ res, resolveNamedPerson, clanId, currentMemberId, parsed }) {
    const { intent } = parsed;
    const { filter } = parsed.entities;
    const side = filter.person;
    if (side?.self && !currentMemberId) return { success: true, intent, answer: needsCurrentPersonAnswer(), confidence: 0.2, needsPersonSelection: true };
    let found = null;
    if (side) {
        found = side.self
            ? await relationshipEngine.getPerson(currentMemberId, { clanId })
            : await resolveNamedPerson(res, clanId, intent, side.names, currentMemberId);
        if (!found) return null; // đã hỏi lại chọn người hoặc báo không tìm thấy qua res
    }
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const reference = found ? graph.people.get(Number(found.id)) || found : null;
    const { answer, people } = describeAgeList([...graph.people.values()], filter, { reference, self: Boolean(side?.self) });
    return {
        success: true,
        intent,
        answer,
        confidence: parsed.confidence || 0.86,
        people: people.slice(0, MAX_LISTED).map((person) => ({ id: person.id, name: relationshipEngine.personName(person) })),
    };
}

module.exports = { handleAgeList, describeAgeList };
