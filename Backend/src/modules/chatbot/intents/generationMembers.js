// "Đời thứ 4 có những ai?", "Ai còn sống ở đời thứ 2?", "Những ai đã mất?" (trước đây đi tra tên người là cả câu
// hoặc không hiểu). Đọc chữ có dấu (accentMatch), không bỏ dấu.
// Câu đếm ("Đời thứ 4 có bao nhiêu người") vẫn do parseStatsCount lo. Handler: generationMembersHandler.js.
const { stripQuestionNoise } = require('./shared');
const { words } = require('./accentMatch');

const GEN = '(?:đời|thế hệ) (?:thứ ?(?<generation>\\d{1,3}|nhất|hai|ba|tư|bốn|năm|sáu|bảy|tám|chín|mười)|(?<number>\\d{1,3})|(?<first>đầu tiên|đầu))';
const ORDINALS = [['nhất', 1], ['hai', 2], ['ba', 3], ['tư', 4], ['bốn', 4], ['năm', 5], ['sáu', 6], ['bảy', 7], ['tám', 8], ['chín', 9], ['mười', 10]];
const WHO = '(?:những ai|có những ai|gồm những ai|có ai|gồm ai|là những ai|là ai|có những người nào|gồm những người nào)';
const ASKER = '(?:những ai|ai|những người nào|người nào)';
const LIST = '(?:liệt kê|kể tên|danh sách)(?: tất cả| các)?(?: những người| người| thành viên)?';
const STATUS = '(?<status>đã mất|đã khuất|đã qua đời|còn sống|đang sống|còn tại thế)';
const SCOPE = '(?:trong (?:họ|dòng họ|gia phả) )?';
const FORMS = [
    words(`^${GEN} ${WHO}$`),
    words(`^${ASKER} (?:(?:thuộc|ở|là) )?${GEN}$`),
    words(`^${LIST}(?: thuộc| ở| của)? ${GEN}$`),
    // lọc còn sống / đã mất, có hoặc không kèm đời
    words(`^${SCOPE}${ASKER} ${STATUS}(?: (?:ở|thuộc|trong) ${GEN})?$`),
    words(`^${GEN} ${ASKER} ${STATUS}$`),
    words(`^${GEN} (?:còn )?(?:những )?ai ${STATUS}$`),
    words(`^${GEN} còn (?:những )?ai (?<status>sống)$`),
    words(`^(?:liệt kê|danh sách)(?: tất cả| toàn bộ| các)* (?<all>thành viên)(?: trong (?:họ|dòng họ|gia phả))?$`),
    words(`^${LIST} ${STATUS}(?: (?:ở|thuộc|trong) ${GEN})?$`),
];
const DECEASED = words('đã');

function generationOf({ generation, number, first }) {
    if (first) return 1;
    const raw = String(generation || number || '').toLocaleLowerCase('vi');
    if (!raw) return null;
    return /^\d+$/.test(raw) ? Number(raw) : (ORDINALS.find(([word]) => word === raw) || [])[1] || null;
}

function parseGenerationMembers(message) {
    const text = stripQuestionNoise(message);
    const found = FORMS.map((form) => form.match(text)).find(Boolean);
    if (!found) return null;
    const generation = generationOf(found.groups);
    const raw = found.groups.status;
    const status = raw ? (DECEASED.test(raw) ? 'deceased' : 'living') : null;
    if (!status && !found.groups.all && !(generation > 0)) return null;
    return { intent: 'generation_members', confidence: 0.88, graphOnly: true, entities: status ? { generation, status } : { generation } };
}

module.exports = { parseGenerationMembers };
