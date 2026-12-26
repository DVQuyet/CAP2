// Danh sách người theo mệnh (intents/elementList.js). Mệnh tính theo năm sinh âm lịch như birthElementHandler.js; người chỉ ghi
// năm sinh mà mệnh đổi theo ngày Tết thì để riêng phần "chưa chắc". Chỉ dùng người mà người hỏi thấy trên cây.
const relationshipEngine = require('./relationshipEngine');
const { dateParts, isoDate } = require('./chatbotFormat');
const { canChiName, solarToLunar } = require('./zodiacHandler');
const { napAmOf } = require('./napAmData');
const { loadVisiblePeople } = require('./visiblePeople');
const { loadAskedPerson, peopleRefs } = require('./askedPerson');

const MAX_LISTED = 30;
const LAST_TET_MONTH = 2; // Tết luôn rơi vào tháng 1 hoặc tháng 2 dương lịch
const { personName } = relationshipEngine;
const elementOf = (lunarYear) => napAmOf(lunarYear).hanh;

// Năm sinh âm lịch và mức chắc chắn. sure = false: chỉ biết năm (hoặc ước chừng) mà sinh trước Tết thì ra mệnh khác. null: chưa ghi năm sinh.
function lunarBirth(person, toLunar = solarToLunar) {
    const precision = person.birth_date_precision || 'exact';
    const parts = precision === 'unknown' ? null : dateParts(person.birth_date);
    if (!parts) return null;
    const lunar = precision === 'exact' ? toLunar(isoDate(person.birth_date)) : null;
    if (lunar) return { year: lunar.year, sure: true };
    const afterTet = precision === 'month' && parts.month > LAST_TET_MONTH;
    const sameEitherWay = precision !== 'approximate' && elementOf(parts.year) === elementOf(parts.year - 1);
    return { year: parts.year, sure: afterTet || sameEitherWay };
}

const byBirth = (left, right) => left.birth.year - right.birth.year || Number(left.person.id) - Number(right.person.id);

function listText(rows, describe) {
    const rest = rows.length - MAX_LISTED;
    return `${rows.slice(0, MAX_LISTED).map(describe).join(', ')}${rest > 0 ? ` và ${rest} người khác` : ''}`;
}

// Hàm thuần: { answer, people }. exclude: người được đem ra so ("cùng mệnh với tôi"), heading: phần mở đầu thay cho "thuộc mệnh X".
function describeElementList(people, element, { exclude = null, heading = `thuộc mệnh ${element}`, toLunar = solarToLunar } = {}) {
    const others = people.filter((person) => Number(person.id) !== Number(exclude?.id));
    const dated = others.map((person) => ({ person, birth: lunarBirth(person, toLunar) })).filter((row) => row.birth);
    const matches = (year) => elementOf(year) === element;
    const sure = dated.filter(({ birth }) => birth.sure && matches(birth.year)).sort(byBirth);
    const unsure = dated.filter(({ birth }) => !birth.sure && (matches(birth.year) || matches(birth.year - 1))).sort(byBirth);

    const describe = ({ person, birth }) => `${personName(person)} (${canChiName(birth.year)} ${birth.year}, ${napAmOf(birth.year).napAm})`;
    const lines = [sure.length
        ? `Có ${sure.length} người ${heading}: ${listText(sure, describe)}.`
        : `Theo năm sinh ghi trong gia phả, chưa thấy ai chắc chắn ${heading}.`];
    if (unsure.length) {
        lines.push(`Chưa chắc: ${listText(unsure, ({ person, birth }) => `${personName(person)} (sinh ${birth.year})`)}; gia phả không ghi đủ ngày sinh, mà sinh trước hay sau Tết thì mệnh khác nhau.`);
    }
    lines.push('Mệnh tính theo năm sinh âm lịch.');
    const missing = others.length - dated.length;
    if (missing) lines.push(`(${missing} người chưa ghi năm sinh nên không tính được.)`);
    return { answer: lines.join(' '), people: [...sure, ...unsure].map((row) => row.person) };
}

async function handleElementList(ctx) {
    const { clanId, parsed } = ctx;
    const reply = ({ answer, people = [] }) => ({ success: true, intent: parsed.intent, answer, confidence: parsed.confidence || 0.86, people: peopleRefs(people, MAX_LISTED) });
    if (parsed.entities.element) return reply(describeElementList(await loadVisiblePeople(clanId), parsed.entities.element));

    const side = parsed.entities.person;
    const asked = await loadAskedPerson(ctx, side);
    if (!asked.person) return asked.payload;
    const who = side.self ? 'bạn' : personName(asked.person);
    const birth = lunarBirth(asked.person);
    if (!birth) return reply({ answer: `Gia phả chưa ghi năm sinh của ${who} nên tôi chưa tính được mệnh để so.` });
    if (!birth.sure) return reply({ answer: `Gia phả chỉ ghi ${who} sinh năm ${birth.year}, chưa đủ ngày để biết sinh trước hay sau Tết nên tôi chưa chắc mệnh. Có thể là mệnh ${elementOf(birth.year)} hoặc ${elementOf(birth.year - 1)}.`, people: [asked.person] });
    const element = elementOf(birth.year);
    return reply(describeElementList([...asked.graph.people.values()], element, { exclude: asked.person, heading: `cùng mệnh ${element} với ${who}` }));
}

module.exports = { handleElementList, describeElementList, lunarBirth };
