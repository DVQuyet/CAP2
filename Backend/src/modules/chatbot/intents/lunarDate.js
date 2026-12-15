// Câu hỏi đổi ngày âm / dương: "Hôm nay mấy âm lịch?", "Còn mấy ngày nữa đến Tết?", "Rằm tháng 7 là ngày nào dương?",
// "X sinh ngày bao nhiêu âm lịch?". Trước đây "hôm nay âm lịch" trả "Không có sự kiện nào hôm nay". Đọc chữ có dấu.
// Câu hỏi ý nghĩa ("Rằm tháng 7 là ngày gì") vẫn do kho phong tục.
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, isSelf } = require('./accentMatch');

const END = '(?: vậy| thế| nhỉ| ạ| rồi)?$';
const ASK = '(?:ngày nào|ngày mấy|ngày bao nhiêu|bao nhiêu|mấy|hôm nào|khi nào|ngày gì)';
const DAY = '(?<day>hôm nay|ngày mai|hôm qua)';
const TODAY = [
    words(`^${DAY}(?: là)?(?: ${ASK}| mùng mấy)?(?: là)? âm(?: lịch)?(?: là)?(?: ${ASK}| mùng mấy)?${END}`),
    words(`^(?:âm lịch|lịch âm|ngày âm)(?: của)? ${DAY}(?: là)?(?: ${ASK})?${END}`),
];
const TET = [
    words(`^còn (?:bao lâu|mấy ngày|bao nhiêu ngày)(?: nữa)?(?: là)?(?: đến| tới)? tết(?: nguyên đán| âm lịch| âm)?${END}`),
    words(`^tết(?: nguyên đán| âm lịch| âm)?(?: năm nay| năm sau| năm tới)?(?: là| vào| rơi vào)? (?:ngày nào|ngày mấy|ngày bao nhiêu|khi nào)(?: dương(?: lịch)?)?${END}`),
];
const MONTH = '(?<month>\\d{1,2}|giêng|chạp)';
const LUNAR_DAY = '(?:(?<full>rằm)|(?:mùng|mồng|ngày) (?<date>\\d{1,2}))';
const TO_SOLAR = words(`^${LUNAR_DAY} tháng ${MONTH}(?: âm(?: lịch)?)?(?: (?:năm )?(?<year>nay|sau|tới|\\d{4}))?(?: âm(?: lịch)?)?(?: là| vào| rơi vào)? ${ASK}(?: theo)? dương(?: lịch)?${END}`);
const TO_LUNAR = words(`^(?:ngày )?(?<date>\\d{1,2})/(?<month>\\d{1,2})(?:/(?<year>\\d{4}))?(?: dương(?: lịch)?)?(?: là)? (?:${ASK} )?âm(?: lịch)?(?: là)?(?: ${ASK})?${END}`);
const BIRTH = [
    words(`^(?<name>.+?) sinh(?: vào)? (?:ngày (?:bao nhiêu|mấy|nào|gì) )(?:theo )?(?:âm lịch|âm|lịch âm)${END}`),
    words(`^(?<name>.+?) sinh(?: vào)? ngày âm(?: lịch)?(?: là)?(?: ${ASK}| nào)?${END}`),
    words(`^(?:ngày sinh âm(?: lịch)?|sinh nhật âm(?: lịch)?)(?: của)? (?<name>.+?)(?: là)?(?: ${ASK})?${END}`),
];
const NEXT = words('^(?:sau|tới)$');
const TOMORROW = words('^ngày mai$');
const YESTERDAY = words('^hôm qua$');
const FIRST_MONTH = words('^giêng$');
const LAST_MONTH = words('^chạp$');

const intent = (entities) => ({ intent: 'lunar_date', confidence: 0.88, graphOnly: true, entities });
const firstMatch = (forms, text) => forms.map((form) => form.match(text)).find(Boolean);

function lunarMonth(raw) {
    if (FIRST_MONTH.test(raw)) return 1;
    return LAST_MONTH.test(raw) ? 12 : Number(raw);
}

function parseDayOfYear(text) {
    const toSolar = TO_SOLAR.match(text);
    if (toSolar) {
        const { full, date, month, year } = toSolar.groups;
        const entities = { mode: 'to_solar', day: full ? 15 : Number(date), month: lunarMonth(month) };
        if (year) entities.year = /^\d+$/.test(year) ? Number(year) : NEXT.test(year) ? 'next' : null;
        return entities.day >= 1 && entities.day <= 30 && entities.month >= 1 && entities.month <= 12 ? intent(entities) : null;
    }
    const toLunar = TO_LUNAR.match(text);
    if (!toLunar) return null;
    const { date, month, year } = toLunar.groups;
    return intent({ mode: 'to_lunar', day: Number(date), month: Number(month), year: year ? Number(year) : null });
}

function parseLunarDate(message) {
    const text = stripQuestionNoise(message);
    const today = firstMatch(TODAY, text);
    if (today) {
        const day = today.groups.day;
        return intent({ mode: 'today', offset: TOMORROW.test(day) ? 1 : YESTERDAY.test(day) ? -1 : 0 });
    }
    if (firstMatch(TET, text)) return intent({ mode: 'tet' });
    const birth = firstMatch(BIRTH, text);
    if (birth) {
        const name = birth.groups.name.trim();
        const self = isSelf(name);
        return intent({ mode: 'birth', self, targetName: self ? [] : makeNameAlternatives(name) });
    }
    return parseDayOfYear(text);
}

module.exports = { parseLunarDate };
