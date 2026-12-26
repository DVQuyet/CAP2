// "Vì sao tôi gọi X là chú?", "Tại sao X là chú tôi?": hỏi lý do của một cách gọi. Trước đây không hiểu câu này.
// Đọc chữ có dấu; handler (kinshipWhyHandler.js) lấy quan hệ thật trên cây, không tin cách gọi trong câu hỏi.
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, isSelf } = require('./accentMatch');
const { splitKinshipTerms } = require('../kinshipTermService');

const WHY = '(?:vì sao|tại sao|vì đâu|sao)(?: mà)?';
const TERM = '(?<term>\\p{L}+(?: \\p{L}+){0,2}?)'; // "chú", "em họ", "cháu dâu họ"
const FORMS = [
    words(`^${WHY}(?: {self})?(?: (?:lại|phải|cần))* (?:gọi|kêu) (?<name>.+?) (?:là|bằng) ${TERM}(?: của {self})?$`),
    words(`^${WHY} (?<name>.+?)(?: lại)? là ${TERM}(?: của)? {self}$`),
];

function parseKinshipWhy(message) {
    const text = stripQuestionNoise(message);
    const found = FORMS.map((form) => form.match(text)).find(Boolean);
    const name = found?.groups.name.trim();
    if (!name || isSelf(name)) return null;
    const { terms, rest } = splitKinshipTerms(found.groups.term);
    if (terms.length !== 1 || rest.length) return null; // "trưởng tộc", "người giữ sổ": không phải cách xưng hô
    return {
        intent: 'kinship_why',
        confidence: 0.86,
        graphOnly: true,
        entities: { person: { self: false, names: makeNameAlternatives(name) }, term: terms[0].text, termKeys: terms[0].keys },
    };
}

module.exports = { parseKinshipWhy };
