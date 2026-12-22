// Câu về một người: còn bao lâu đến sinh nhật / mất bao lâu rồi, nghề nghiệp (gia phả không có mục này), "X làm gì"
// (intents/personActivity.js), anh chị em cùng cha khác mẹ / cùng mẹ khác cha. Đọc chữ có dấu.
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, isSelf } = require('./accentMatch');
const { ACTIVITY_QUESTION } = require('./personActivity');

const END = '(?: vậy| thế| nhỉ| ạ)?$';
const BIRTHDAY = words(`^còn (?:bao lâu|mấy ngày|bao nhiêu ngày)(?: nữa)?(?: là)?(?: đến| tới) sinh nhật(?: của)? (?<name>.+?)${END}`);
const SINCE_DEATH = words(`^(?<name>.+?) (?:đã )?(?:mất|qua đời|từ trần) (?:được )?(?:bao lâu|mấy năm|bao nhiêu năm)(?: rồi)?${END}`);
const JOB = words(`^(?<name>.+?) (?:làm (?:nghề|công việc|việc) (?:gì|nào)|nghề nghiệp (?:là )?gì|làm nghề gì)${END}`);
const KIND = '(?<kind>cùng cha khác mẹ|cùng bố khác mẹ|cùng mẹ khác cha|cùng mẹ khác bố)';
const SIBLING = '(?:anh chị em|anh em|chị em)';
const HALF = [
    words(`^(?:những )?${SIBLING} ${KIND} (?:với|của) (?<name>.+?)(?: là (?:ai|những ai)| gồm (?:những )?ai)?${END}`),
    words(`^(?<name>.+?) có ${SIBLING} ${KIND}(?: nào)?(?: không)?${END}`),
    words(`^(?<name>.+?) có (?:bao nhiêu|mấy) (?:người )?${SIBLING} ${KIND}${END}`),
];
const JOB_OF = words(`^{occupation} (?:của )?(?<name>.+?) (?:là )?gì${END}`);
const SIDE_HOMETOWN = words(`^quê (?<side>nội|ngoại)(?: (?:của )?(?:tôi|mình|tui))?(?: là| ở)? (?:ở )?(?:đâu|chỗ nào|tỉnh nào)${END}`);
const [MATERNAL, SAME_MOTHER] = [words('^ngoại$'), words('^cùng mẹ')];

function target(name) {
    const clean = name.trim();
    const self = isSelf(clean);
    return { self, targetName: self ? [] : makeNameAlternatives(clean) };
}

const intent = (entities) => ({ intent: 'person_extra', confidence: 0.86, graphOnly: true, entities });

function parsePersonExtra(message) {
    const text = stripQuestionNoise(message);
    const home = SIDE_HOMETOWN.match(text);
    if (home) return intent({ kind: 'side_hometown', side: MATERNAL.test(home.groups.side) ? 'maternal' : 'paternal', self: true, targetName: [] });
    for (const [kind, form] of [['birthday', BIRTHDAY], ['since_death', SINCE_DEATH], ['job', JOB], ['job', JOB_OF], ['activity', ACTIVITY_QUESTION]]) {
        const found = form.match(text);
        if (found) return intent({ kind, ...target(found.groups.name), ...(found.groups.now ? { now: true } : {}) });
    }
    const half = HALF.map((form) => form.match(text)).find(Boolean);
    if (!half) return null;
    return intent({ kind: 'half_siblings', shared: SAME_MOTHER.test(half.groups.kind) ? 'mother' : 'father', ...target(half.groups.name) });
}

module.exports = { parsePersonExtra };
