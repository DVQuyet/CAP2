// Tuổi âm (can chi, con giáp) theo ngày sinh ghi trong gia phả (intents/zodiac.js).
const relationshipEngine = require('./relationshipEngine');
const { dateParts, formatDateWithPrecision } = require('./chatbotFormat');
const { needsCurrentPersonAnswer } = require('./dataIntentHandlers');
const { lunarBirthYear } = require('./lunarBirthYear');

const STEMS = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'];
const BRANCHES = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];
const ANIMALS = ['chuột', 'trâu', 'hổ', 'mèo', 'rồng', 'rắn', 'ngựa', 'dê', 'khỉ', 'gà', 'chó', 'lợn'];

const solarToLunar = (iso) => require('../calendar/calendar.controller').solarIsoToLunar(iso);

// Hàm thuần: tên tuổi của một năm âm lịch, ví dụ 1987 -> "Đinh Mão (con mèo)".
const canChiName = (year) => `${STEMS[(year + 6) % 10]} ${BRANCHES[(year + 8) % 12]}`;
const canChiOf = (year) => `${canChiName(year)} (con ${ANIMALS[(year + 8) % 12]})`;

// Hàm thuần (toLunar truyền vào được): câu trả lời theo độ chính xác ngày sinh ghi trong gia phả.
function describeZodiac(person, toLunar = solarToLunar) {
    const name = relationshipEngine.personName(person);
    const precision = person.birth_date_precision || 'exact';
    const parts = precision === 'unknown' ? null : dateParts(person.birth_date);
    if (!parts) return `Gia phả chưa ghi ngày sinh của ${name} nên tôi chưa tính được tuổi âm.`;
    const lunarYear = lunarBirthYear(person, toLunar);
    if (!lunarYear) {
        const year = precision === 'approximate' ? `khoảng năm ${parts.year}` : `năm ${parts.year}`;
        return `Gia phả chỉ ghi ${name} sinh ${year}: tuổi ${canChiOf(parts.year)}. Nếu sinh trước Tết năm đó thì là tuổi ${canChiOf(parts.year - 1)}.`;
    }
    const note = lunarYear === parts.year ? '' : ` (trước Tết, còn thuộc năm âm lịch ${lunarYear})`;
    return `${name} sinh ${formatDateWithPrecision(person.birth_date, precision)}${note}, tuổi ${canChiOf(lunarYear)}.`;
}

async function handleZodiac({ res, resolveNamedPerson, clanId, currentMemberId, parsed }) {
    const { intent } = parsed;
    const side = parsed.entities.person;
    if (side.self && !currentMemberId) return { success: true, intent, answer: needsCurrentPersonAnswer(), confidence: 0.2, needsPersonSelection: true };
    const found = side.self
        ? await relationshipEngine.getPerson(currentMemberId, { clanId })
        : await resolveNamedPerson(res, clanId, intent, side.names, currentMemberId);
    if (!found) return null; // đã hỏi lại chọn người hoặc báo không tìm thấy qua res
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const person = graph.people.get(Number(found.id)) || found;
    return {
        success: true,
        intent,
        answer: describeZodiac(person),
        confidence: parsed.confidence || 0.86,
        people: [{ id: person.id, name: relationshipEngine.personName(person) }],
    };
}

module.exports = { handleZodiac, describeZodiac, canChiOf, canChiName, solarToLunar };
