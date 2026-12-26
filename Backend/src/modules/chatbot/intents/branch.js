// Câu hỏi về chi/nhánh: "Dòng họ có những chi nào?", "Tôi thuộc chi nào?", "Ai là trưởng chi?". Đọc chữ có dấu (accentMatch).
// Bước sửa dấu có thể đổi "chi" thành "chị" trong câu có dấu, nên các mẫu dưới nhận cả hai ở đúng vị trí của "chi".
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, isSelf } = require('./accentMatch');

const BRANCH = '(?:chi|chị|nhánh|chi nhánh|phái|chi họ)';
const CLAN = '(?:dòng họ|họ|gia phả|họ tộc|cả họ)(?: này| ta| nhà)?(?: {self})?';
// Đếm chi ("có mấy chi") đã có ở intents/stats.js; ở đây chỉ nhận câu hỏi gồm những chi nào.
const LIST = [
    words(`^${CLAN} (?:có|gồm|chia (?:làm|thành)) (?:những|các) ${BRANCH} nào$`),
    words(`^(?:có|gồm) (?:những|các) ${BRANCH} nào(?: trong ${CLAN})?$`),
];
const PERSON = words(`^(?<name>.+?) (?:là |thuộc |ở )(?:người )?${BRANCH} (?:nào|mấy|thứ mấy|gì)(?: (?:trong|của) ${CLAN})?$`);
const LEADER = [
    words(`^(?:ai|người nào) (?:là |làm |đang làm )?trưởng (?:chi|chị|nhánh|phái)(?: .+)?$`),
    words(`^trưởng (?:chi|chị|nhánh|phái)(?: .+?)? là (?:ai|người nào)$`),
];
// "chị 2 có những ai": số đứng ngay sau thì "chị" là "chi" bị sửa dấu.
const MEMBERS = words('^(?:(?:chi|nhánh|phái)(?: thứ)?|(?:chị|chi)(?= \\d)) (?<branch>trưởng|cả|hai|ba|tư|năm|sáu|út|thứ \\S+|\\d{1,2}) (?:gồm|có|gồm có)(?: tất cả)? (?:những ai|ai|những người nào|bao nhiêu người|mấy người)$');
const MEMBERS_OF = words('^(?:có )?(?:những )?(?:ai|người nào)(?: là)? (?:thuộc|ở|trong|người)(?: về)? (?:chi|chị|nhánh|phái)(?: thứ)? (?<branch>\\d{1,2}|trưởng|cả|út)$'); // "Những ai thuộc chi 2?"
// "Trong chi 2 ai còn sống?", "Chi 2 có mấy người còn sống?"
const LIVING_MEMBERS = words('^(?:trong )?(?:chi|chị|nhánh|phái)(?: thứ)? (?<branch>\\d{1,2}|trưởng|cả|út)(?: có)? (?:những )?(?:ai|người nào|bao nhiêu người|mấy người)(?: là)? (?:(?:đang |vẫn )?(?:còn|đang) sống)$');
const NOT_PERSON = words('^(?:ai|người nào|những ai|đây|nhà thờ)\\b');

const intent = (entities) => ({ intent: 'clan_branch', confidence: 0.86, graphOnly: true, entities });

function parseBranch(message) {
    const text = stripQuestionNoise(message);
    if (LEADER.some((form) => form.test(text))) return intent({ mode: 'leader' });
    if (LIST.some((form) => form.test(text))) return intent({ mode: 'list' });
    const living = LIVING_MEMBERS.match(text);
    if (living) return intent({ mode: 'members', branch: living.groups.branch, living: true });
    const members = MEMBERS.match(text) || MEMBERS_OF.match(text);
    if (members) return intent({ mode: 'members', branch: members.groups.branch });
    const found = PERSON.match(text);
    const name = found && found.groups.name.trim();
    if (!name || NOT_PERSON.test(name)) return null;
    return intent({ mode: 'person', person: isSelf(name) ? { self: true, names: [] } : { self: false, names: makeNameAlternatives(name) } });
}

module.exports = { parseBranch };
