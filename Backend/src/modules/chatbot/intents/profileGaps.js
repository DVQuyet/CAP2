// "Hồ sơ của tôi còn thiếu gì?", "Hồ sơ ông Tổ thiếu gì?" (một người) và "Ai chưa có cha mẹ?", "Ai chưa ghi tên mẹ?" (cả cây).
// Trước đây các câu này không hiểu hoặc đi tra tên người. Mẫu "ai chưa có ..." dùng chung với intents/missingInfo.js.
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, isSelf } = require('./accentMatch');
const { FORMS } = require('./missingInfo');

const STILL = '(?: (?:vẫn|còn|đang|bị))*';
const WHAT = '(?:thông tin|dữ liệu|mục|phần)';
const TAIL = '(?: trong (?:hồ sơ|gia phả|cây))?(?: vậy| thế| nhỉ| ạ| nữa)*$';
const GAPS = [
    words(`^(?:hồ sơ|thông tin|dữ liệu)(?: cá nhân)?(?: của)? (?<name>.+?)${STILL} (?:thiếu|chưa (?:có|ghi|điền|nhập)) (?:những )?(?:${WHAT} )?(?:gì|nào|những gì)${TAIL}`),
    words(`^(?:hồ sơ|thông tin|dữ liệu)(?: cá nhân)?(?: của)? (?<name>.+?)(?: đã)? (?:đủ|đầy đủ)(?: ${WHAT})? chưa${TAIL}`),
    words(`^(?<name>.+?)${STILL} thiếu (?:những )?${WHAT} (?:gì|nào)${TAIL}`),
    words(`^(?<name>{self}) (?:cần|phải|nên)(?: phải)? (?:bổ sung|điền|nhập|cập nhật)(?: thêm)?(?: những)?(?: ${WHAT})? gì(?: (?:vào|cho|trong) hồ sơ(?: của (?:tôi|mình))?)?${TAIL}`),
];
const NOT_PERSON = words('\\b(?:ai|nào|gì|gia phả|dòng họ|cả họ|cây|nhánh|chi|quỹ|giỗ|lễ|lịch|sự kiện|thành viên)\\b');

const FATHER = '(?:cha|bố|ba|tía)';
const MOTHER = '(?:mẹ|má)';
const NAME_OF = '(?:(?:tên|họ tên|thông tin)(?: của)? )?';
const lacksParent = (source) => words(`^${FORMS.SCOPE}${FORMS.WHO}${FORMS.LACKS} ${NAME_OF}${source}${FORMS.END}`);
const PARENTS = [
    ['both', lacksParent(`(?:${FATHER}(?:,| và| hay| hoặc|/)? ?(?:tên )?${MOTHER}|phụ huynh)`)],
    ['father', lacksParent('(?<word>cha|bố|ba|tía)')],
    ['mother', lacksParent('(?<word>mẹ|má)')],
];
// Gõ không dấu "ba" là cha hay bà, "ma" là má hay mà: không đoán.
const UNCLEAR_PLAIN = /^(?:ba|ma)$/i;

function parsePersonGaps(message) {
    const text = stripQuestionNoise(message);
    const found = GAPS.map((form) => form.match(text)).find(Boolean);
    const name = found?.groups.name.trim();
    if (!name || (!isSelf(name) && NOT_PERSON.test(name))) return null;
    const person = isSelf(name) ? { self: true, names: [] } : { self: false, names: makeNameAlternatives(name) };
    return { intent: 'person_gaps', confidence: 0.86, graphOnly: true, entities: { person } };
}

function parseMissingParents(message) {
    const text = stripQuestionNoise(message);
    for (const [side, form] of PARENTS) {
        const found = form.match(text);
        if (!found) continue;
        if (found.plainMatch && UNCLEAR_PLAIN.test(found.groups.word || '')) return null;
        return { intent: 'missing_parents', confidence: 0.86, graphOnly: true, entities: { side } };
    }
    return null;
}

module.exports = { parsePersonGaps, parseMissingParents };
