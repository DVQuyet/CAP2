// Can chi và nạp âm ("mệnh") theo năm sinh âm lịch (intents/birthElement.js). Sinh trước Tết thì thuộc năm âm lịch trước,
// cùng cách tính với zodiacHandler.js. Chỉ nêu can chi, nạp âm; không diễn giải hợp khắc, không bói toán.
const relationshipEngine = require('./relationshipEngine');
const { dateParts, isoDate, formatDateVN } = require('./chatbotFormat');
const { canChiName, canChiOf, solarToLunar } = require('./zodiacHandler');
const { napAmOf } = require('./napAmData');
const { loadAskedPerson, peopleRefs } = require('./askedPerson');

const FORTUNE_ANSWER = 'Trợ lý không xem bói, xem hợp tuổi hay chọn ngày giờ. Tôi chỉ cho biết can chi và nạp âm (mệnh) theo năm sinh, '
    + 'ví dụ: "Tôi mệnh gì?", "Sinh năm 1984 là mệnh gì?".';
const LAST_TET_MONTH = 2; // Tết luôn rơi vào tháng 1 hoặc tháng 2 dương lịch

const lowerFirst = (text) => text.charAt(0).toLocaleLowerCase('vi') + text.slice(1);

// Hàm thuần: 1984 -> "mệnh Kim – Hải Trung Kim (vàng trong biển)".
function elementText(lunarYear) {
    const { napAm, nghia, hanh, tenKhac } = napAmOf(lunarYear);
    return `mệnh ${hanh} – ${napAm}${tenKhac ? `, còn gọi ${tenKhac}` : ''} (${lowerFirst(nghia)})`;
}

const yearText = (lunarYear) => `năm ${canChiName(lunarYear)} (${lunarYear}), ${elementText(lunarYear)}`;

// Hàm thuần: câu trả lời cho "sinh năm N mệnh gì", "năm N là năm con gì".
function describeYear(year) {
    return `Năm âm lịch ${year} là năm ${canChiOf(year)}, ${elementText(year)}. Người sinh trước Tết năm ${year} thì tính theo ${yearText(year - 1)}.`;
}

// Hàm thuần (toLunar truyền vào được): câu trả lời theo độ chính xác ngày sinh ghi trong gia phả.
function describeElement(person, { self = false, toLunar = solarToLunar } = {}) {
    const name = relationshipEngine.personName(person);
    const precision = person.birth_date_precision || 'exact';
    const parts = precision === 'unknown' ? null : dateParts(person.birth_date);
    if (!parts) return `Gia phả chưa ghi năm sinh của ${self ? 'bạn' : name} nên tôi chưa tính được mệnh.`;
    const lunar = precision === 'exact' ? toLunar(isoDate(person.birth_date)) : null;
    if (lunar) {
        const note = lunar.year === parts.year ? '' : ` Ngày sinh ${formatDateVN(person.birth_date)} còn trước Tết nên tính theo năm âm lịch ${lunar.year}.`;
        return `${name} sinh ${yearText(lunar.year)}.${note}`;
    }
    const about = precision === 'approximate' ? 'khoảng ' : '';
    if (precision === 'month' && parts.month > LAST_TET_MONTH) return `${name} sinh ${yearText(parts.year)}.`;
    return `${name} sinh ${about}${yearText(parts.year)}. Gia phả không ghi đủ ngày sinh nên có thể lệch: nếu sinh trước Tết năm ${parts.year} thì tính theo ${yearText(parts.year - 1)}.`;
}

async function handleBirthElement(ctx) {
    const { parsed } = ctx;
    const { kind, year, person: side } = parsed.entities;
    const reply = (answer, people = []) => ({ success: true, intent: parsed.intent, answer, confidence: parsed.confidence || 0.86, people: peopleRefs(people) });
    if (kind === 'fortune') return reply(FORTUNE_ANSWER);
    if (kind === 'year') return reply(describeYear(year));
    const asked = await loadAskedPerson(ctx, side);
    if (!asked.person) return asked.payload;
    return reply(describeElement(asked.person, { self: side.self }), [asked.person]);
}

module.exports = { handleBirthElement, describeElement, describeYear, elementText, FORTUNE_ANSWER };
