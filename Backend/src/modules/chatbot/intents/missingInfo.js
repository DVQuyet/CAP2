// Hồ sơ còn thiếu, để người quản lý biết cần bổ sung gì: "Những ai chưa có ngày sinh?", "Ai chưa có ảnh?",
// "Ai đã mất mà chưa ghi ngày giỗ?", "Hồ sơ nào còn thiếu thông tin?". Trước đây các câu này đi tra tên người,
// xem giỗ sắp tới hoặc đếm cả họ. Đọc chữ có dấu.
const { stripQuestionNoise } = require('./shared');
const { words } = require('./accentMatch');

const SCOPE = '(?:trong (?:họ|dòng họ|gia phả|cây)(?: mình| ta| tôi)? (?:còn )?)?';
const END = '(?: trong (?:họ|dòng họ|gia phả|cây)(?: mình| ta| tôi)?)?(?: không| vậy| thế| nhỉ| ạ)?$';
const WHO = '(?:có |liệt kê |danh sách )?(?:(?:những |các )?(?:ai|người nào|thành viên nào|hồ sơ nào|người|thành viên|hồ sơ(?: của (?:những )?ai)?)|(?:bao nhiêu|mấy) (?:người|thành viên|hồ sơ))';
const DECEASED = '(?: (?<deceased>đã mất|đã khuất|đã qua đời))?(?: mà| nhưng)?';
const LACKS = '(?: (?:vẫn|còn|đang|bị))*(?: (?:chưa|không)(?: được)?(?: (?:có|ghi|nhập|điền|cập nhật|bổ sung|biết|rõ))+| thiếu)';

const FIELDS = [
    ['birth_year', 'năm sinh'],
    ['birth', '(?:ngày (?:tháng )?(?:năm )?sinh|sinh nhật)'],
    ['photo', '(?<photo>ảnh|hình|chân dung|avatar)(?: (?:đại diện|chân dung|ảnh|thờ))?(?: trong hồ sơ)?'],
    ['anniversary', '(?:ngày giỗ|ngày kỵ|ngày cúng giỗ)'],
    ['death', '(?:ngày|năm) mất'],
    ['hometown', '(?:quê quán|quê|nguyên quán)'],
].map(([field, source]) => [field, words(`^${SCOPE}${WHO}${DECEASED}${LACKS} ${source}${END}`)]);
const PHOTO_EXPLICIT = words(' (?:đại diện|chân dung|thờ|trong hồ sơ)\\b');

const WHAT = '(?:thông tin|dữ liệu|hồ sơ)';
const OVERVIEW = [
    words(`^${SCOPE}${WHO}${DECEASED}(?: (?:vẫn|còn|đang|bị))* (?:thiếu|(?:chưa|không)(?: có| ghi)? (?:đủ|đầy đủ))(?: ${WHAT})?${END}`),
    words(`^(?:gia phả|dòng họ|cây(?: gia phả)?)(?: mình| này| ta)?(?: (?:vẫn|còn|đang))* thiếu (?:${WHAT} )?(?:gì|những gì|nào|của ai|của những ai)${END}`),
];

const intent = (entities) => ({ intent: 'missing_info', confidence: 0.86, graphOnly: true, entities });

function parseMissingInfo(message) {
    const text = stripQuestionNoise(message);
    for (const [field, form] of FIELDS) {
        const found = form.match(text);
        if (!found) continue;
        // "ai chua co anh": không dấu thì "ảnh" và "anh" (anh trai) viết như nhau -> hỏi lại.
        const unsure = field === 'photo' && found.plainMatch && /^anh$/i.test(found.groups.photo) && !PHOTO_EXPLICIT.test(text);
        // Ngày giỗ, ngày mất vốn chỉ xét người đã mất nên không cần ghi thêm.
        const deceasedOnly = Boolean(found.groups.deceased) && !['anniversary', 'death'].includes(field);
        return intent({ field, ...(deceasedOnly && { deceasedOnly }), ...(unsure && { unsure }) });
    }
    const overview = OVERVIEW.map((form) => form.match(text)).find(Boolean);
    return overview ? intent({ field: 'any', ...(overview.groups?.deceased && { deceasedOnly: true }) }) : null;
}

// FORMS: mẫu "ai chưa có ..." dùng chung với intents/profileGaps.js.
module.exports = { parseMissingInfo, FORMS: { SCOPE, WHO, LACKS, END } };
