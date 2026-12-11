// "Đời thứ 4 có những ai?", "Những ai thuộc đời thứ 4?", "Liệt kê đời 3" (trước đây đi find_generation với tên là cả câu
// -> "chưa tìm thấy thành viên khớp với 'Đời thứ 4 có những ai'"). Đọc chữ có dấu (accentMatch), không bỏ dấu.
// Câu đếm ("Đời thứ 4 có bao nhiêu người") vẫn do parseStatsCount lo. Handler: generationMembersHandler.js.
const { stripQuestionNoise } = require('./shared');
const { words } = require('./accentMatch');

const GEN = '(?:đời|thế hệ)\\s*(?:thứ\\s*)?(?<generation>\\d{1,3})';
const WHO = '(?:những ai|có những ai|gồm những ai|có ai|gồm ai|là những ai|có những người nào|gồm những người nào)';
const FORMS = [
    words(`^${GEN} ${WHO}$`),
    words(`^(?:những ai|ai|những người nào|người nào) (?:thuộc|ở|là) ${GEN}$`),
    words(`^(?:liệt kê|kể tên|danh sách)(?: những người| người| các thành viên| thành viên)?(?: thuộc| ở| của)? ${GEN}$`),
];

function parseGenerationMembers(message) {
    const text = stripQuestionNoise(message);
    const found = FORMS.map((form) => form.match(text)).find(Boolean);
    if (!found) return null;
    const generation = Number(found.groups.generation);
    if (!Number.isInteger(generation) || generation <= 0) return null;
    return { intent: 'generation_members', confidence: 0.88, graphOnly: true, entities: { generation } };
}

module.exports = { parseGenerationMembers };
