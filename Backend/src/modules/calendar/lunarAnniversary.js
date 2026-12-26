// Ngày giỗ (âm lịch) của một năm âm cụ thể, dùng chung cho lịch và trợ lý.
// Quy ước (thông lệ phổ biến; nhà nào cúng khác thì ghi ngày giỗ riêng trong hồ sơ):
//  - Mất ngày 30 mà năm đó tháng ấy thiếu (29 ngày): giỗ vào ngày 29, ngày cuối tháng, không đẩy sang mùng 1 tháng sau.
//  - Mất trong tháng nhuận: giỗ theo tháng thường cùng tên, năm nào cũng có, không chờ năm nhuận đúng tháng đó.

// Lấy hàm đổi lịch lúc gọi để tránh vòng require với calendar.controller.
const defaultConverters = () => {
    const calendar = require('./calendar.controller');
    return { toSolar: calendar.convertLunar2SolarDate, toLunar: calendar.solarIsoToLunar };
};

const validLunar = (day, month) => Number.isInteger(day) && Number.isInteger(month) && day >= 1 && day <= 30 && month >= 1 && month <= 12;

// Đọc people.death_anniversary_lunar -> { day, month } hoặc null. DB lưu "MM-DD" ("08-15" = rằm tháng 8);
// dạng cũ có gạch chéo là "ngày/tháng" ("15/8"), đúng như người Việt viết.
function parseLunarMonthDay(value) {
    const match = /^(\d{1,2})([-/])(\d{1,2})$/.exec(String(value || '').trim());
    if (!match) return null;
    const [month, day] = (match[2] === '-' ? [match[1], match[3]] : [match[3], match[1]]).map(Number);
    return validLunar(day, month) ? { month, day } : null;
}

// { day, month } âm lịch gốc + năm âm -> { iso, day, month, lunarYear, shiftedFromDay } hoặc null.
// shiftedFromDay khác null khi phải lùi về ngày cuối tháng thiếu (ví dụ 30 -> 29).
function anniversaryInLunarYear(original, lunarYear, converters = defaultConverters()) {
    const day = Number(original?.day);
    const month = Number(original?.month);
    if (!validLunar(day, month) || !Number.isInteger(Number(lunarYear))) return null;
    const year = Number(lunarYear);
    const { toSolar, toLunar } = converters;

    const iso = toSolar(day, month, year, 0, 7);
    const back = iso ? toLunar(iso) : null;
    if (back && back.day === day && back.month === month && !back.leap) {
        return { iso, day, month, lunarYear: year, shiftedFromDay: null };
    }
    if (day < 30) return iso ? { iso, day, month, lunarYear: year, shiftedFromDay: null } : null;

    const lastDayIso = toSolar(29, month, year, 0, 7);
    return lastDayIso ? { iso: lastDayIso, day: 29, month, lunarYear: year, shiftedFromDay: day } : null;
}

// Lần giỗ gần nhất chưa qua tính từ ngày ISO "YYYY-MM-DD" (kể cả chính hôm đó).
function nextAnniversary(original, todayIso, converters = defaultConverters()) {
    const baseYear = Number(String(todayIso).slice(0, 4));
    if (!Number.isInteger(baseYear)) return null;
    for (const lunarYear of [baseYear - 1, baseYear, baseYear + 1]) {
        const found = anniversaryInLunarYear(original, lunarYear, converters);
        if (found && found.iso >= todayIso) return found;
    }
    return null;
}

// Câu ghi chú khi ngày giỗ năm đó phải lùi về cuối tháng; rỗng nếu không lùi.
function shiftNote(anniversary) {
    if (!anniversary?.shiftedFromDay) return '';
    return `Tháng ${anniversary.month} âm lịch năm ${anniversary.lunarYear} chỉ có 29 ngày nên giỗ tính vào ngày 29, ngày cuối tháng.`;
}

module.exports = { parseLunarMonthDay, anniversaryInLunarYear, nextAnniversary, shiftNote };
