// Thứ bậc của một người trong số con của cha/mẹ: "Ông nội tôi là con thứ mấy?", "Cô Hạnh là con thứ mấy?",
// "Bố tôi là con trưởng phải không?", "Đinh Văn Hùng có phải con út không". Đọc chữ có dấu (accentMatch), không bỏ dấu.
// Trước đây các câu này unknown. Handler: childOrderHandler.js (tìm người qua resolveNamedPerson sẵn có).
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, isSelf } = require('./accentMatch');

const RANK = '(?<rank>trưởng|cả|út|đầu|đầu lòng)';
const FORMS = [
    // "X là con thứ mấy (trong nhà)?"
    [words('^(?<name>.+?) là con thứ (?:mấy|bao nhiêu)(?: trong (?:nhà|gia đình|số các con|các anh chị em))?$'), null],
    // "X là con trưởng phải không", "X có phải con út không", "X là con cả à"
    [words(`^(?<name>.+?) (?:có phải )?(?:là )?con (?:trai |gái )?${RANK} (?:phải không|không|đúng không|à|hả|hay không)$`), 'rank'],
];

function parseChildOrder(message) {
    const text = stripQuestionNoise(message);
    for (const [form, kind] of FORMS) {
        const found = form.match(text);
        if (!found) continue;
        const name = found.groups.name.trim();
        const targetName = isSelf(name) ? ['tôi'] : makeNameAlternatives(name);
        const asked = kind ? (/út/u.test(found.groups.rank) ? 'last' : 'first') : null;
        return { intent: 'child_order', confidence: 0.84, graphOnly: true, entities: { targetName, asked } };
    }
    return null;
}

module.exports = { parseChildOrder };
