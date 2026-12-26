// Câu hỏi về chi/nhánh: "Dòng họ có mấy chi?", "Tôi thuộc chi nào?", "Ai là trưởng chi?". Đọc chữ có dấu (accentMatch).
// Bước sửa dấu có thể đổi "chi" thành "chị" trong câu có dấu, nên các mẫu dưới nhận cả hai ở đúng vị trí của "chi".
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, isSelf } = require('./accentMatch');

const BRANCH = '(?:chi|chị|nhánh|chi nhánh|phái|chi họ)';
const CLAN = '(?:dòng họ|họ|gia phả|họ tộc|cả họ)(?: này| ta| nhà)?(?: {self})?';
const COUNT = [
    words(`^${CLAN} (?:có|gồm|chia (?:làm|thành)|được chia thành) (?:tất cả )?(?:mấy|bao nhiêu) ${BRANCH}$`),
    words(`^(?:có|gồm) (?:mấy|bao nhiêu) ${BRANCH}(?: trong ${CLAN})?$`),
    words(`^${CLAN} (?:có|gồm) (?:những|các) ${BRANCH} nào$`),
];
const PERSON = words(`^(?<name>.+?) (?:là |thuộc |ở )(?:người )?${BRANCH} (?:nào|mấy|thứ mấy|gì)(?: (?:trong|của) ${CLAN})?$`);
const LEADER = [
    words(`^(?:ai|người nào) (?:là |làm |đang làm )?trưởng (?:chi|chị|nhánh|phái)(?: .+)?$`),
    words(`^trưởng (?:chi|nhánh|phái)(?: .+?)? là (?:ai|người nào)$`),
];
const MEMBERS = words('^(?:chi|nhánh|phái) (?<branch>trưởng|cả|hai|ba|tư|năm|sáu|út|thứ \\S+|\\d{1,2}) (?:gồm|có|gồm có) (?:những ai|ai|những người nào|bao nhiêu người|mấy người)$');
const NOT_PERSON = words('^(?:ai|người nào|những ai|đây|nhà thờ)\\b');

const intent = (entities) => ({ intent: 'clan_branch', confidence: 0.86, graphOnly: true, entities });

function parseBranch(message) {
    const text = stripQuestionNoise(message);
    if (LEADER.some((form) => form.test(text))) return intent({ mode: 'leader' });
    if (COUNT.some((form) => form.test(text))) return intent({ mode: 'count' });
    const members = MEMBERS.match(text);
    if (members) return intent({ mode: 'members', branch: members.groups.branch });
    const found = PERSON.match(text);
    const name = found && found.groups.name.trim();
    if (!name || NOT_PERSON.test(name)) return null;
    return intent({ mode: 'person', person: isSelf(name) ? { self: true, names: [] } : { self: false, names: makeNameAlternatives(name) } });
}

module.exports = { parseBranch };
