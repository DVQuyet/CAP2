// Can chi và nạp âm ("mệnh") theo năm sinh âm lịch (intents/birthElement.js). Sinh trước Tết thì thuộc năm âm lịch trước,
// cùng cách tính với zodiacHandler.js. Chỉ nêu can chi, nạp âm; không diễn giải hợp khắc, không bói toán.
const relationshipEngine = require('./relationshipEngine');
const { dateParts, formatDateVN, formatDateWithPrecision } = require('./chatbotFormat');
const { canChiName, canChiOf, solarToLunar } = require('./zodiacHandler');
const { solarOf } = require('./lunarDateHandler');
const { vietnamToday } = require('../../shared/utils/vietnamDate');
const { napAmOf } = require('./napAmData');
const { lunarBirthYear } = require('./lunarBirthYear');
const { loadAskedPerson, peopleRefs } = require('./askedPerson');

const FORTUNE_ANSWER = 'Trợ lý không xem bói, xem hợp tuổi hay chọn ngày giờ. Tôi chỉ cho biết can chi và nạp âm (mệnh) theo năm sinh, '
    + 'ví dụ: "Tôi mệnh gì?", "Sinh năm 1984 là mệnh gì?".';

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

// "Năm nay là năm con gì?": theo ngày Việt Nam. Trước Tết thì năm âm lịch vẫn là năm cũ, nói rõ ngày sang năm mới.
function describeCurrentYear(offset = 0, now = new Date()) {
    const today = vietnamToday(now);
    const solarYear = Number(today.slice(0, 4));
    const tet = (year) => formatDateVN(solarOf(1, 1, year));
    if (offset || solarToLunar(today).year === solarYear) {
        const year = solarYear + offset;
        const label = offset > 0 ? 'Năm sau' : offset < 0 ? 'Năm ngoái' : 'Năm nay';
        return `${label} (năm âm lịch ${year}) là năm ${canChiOf(year)}, ${elementText(year)}, tính từ Tết ${tet(year)} đến trước Tết ${tet(year + 1)}.`;
    }
    return `Hôm nay ${formatDateVN(today)} còn trước Tết nên năm âm lịch vẫn là ${solarYear - 1}, năm ${canChiOf(solarYear - 1)}. Từ Tết ${tet(solarYear)} mới sang năm ${canChiOf(solarYear)}, ${elementText(solarYear)}.`;
}

// Hàm thuần (toLunar truyền vào được): câu trả lời theo độ chính xác ngày sinh ghi trong gia phả.
function describeElement(person, { self = false, toLunar = solarToLunar } = {}) {
    const name = relationshipEngine.personName(person);
    const precision = person.birth_date_precision || 'exact';
    const parts = precision === 'unknown' ? null : dateParts(person.birth_date);
    if (!parts) return `Gia phả chưa ghi năm sinh của ${self ? 'bạn' : name} nên tôi chưa tính được mệnh.`;
    const lunarYear = lunarBirthYear(person, toLunar);
    if (lunarYear) {
        const born = formatDateWithPrecision(person.birth_date, precision).replace(/^ngày/, 'Ngày sinh').replace(/^tháng/, 'Tháng sinh');
        const note = lunarYear === parts.year ? '' : ` ${born} còn trước Tết nên tính theo năm âm lịch ${lunarYear}.`;
        return `${name} sinh ${yearText(lunarYear)}.${note}`;
    }
    const about = precision === 'approximate' ? 'khoảng ' : '';
    return `${name} sinh ${about}${yearText(parts.year)}. Gia phả không ghi đủ ngày sinh nên có thể lệch: nếu sinh trước Tết năm ${parts.year} thì tính theo ${yearText(parts.year - 1)}.`;
}

async function handleBirthElement(ctx) {
    const { parsed } = ctx;
    const { kind, year, offset, person: side } = parsed.entities;
    const reply = (answer, people = []) => ({ success: true, intent: parsed.intent, answer, confidence: parsed.confidence || 0.86, people: peopleRefs(people) });
    if (kind === 'fortune') return reply(FORTUNE_ANSWER);
    if (kind === 'current_year') return reply(describeCurrentYear(offset));
    if (kind === 'year') return reply(describeYear(year));
    const asked = await loadAskedPerson(ctx, side);
    if (!asked.person) return asked.payload;
    return reply(describeElement(asked.person, { self: side.self }), [asked.person]);
}

module.exports = { handleBirthElement, describeElement, describeYear, describeCurrentYear, elementText, FORTUNE_ANSWER };
