// Câu so hai người về đời, vai và bên: "Tôi và chú Nam cách nhau mấy đời?", "Tôi với Khôi ai vai trên?",
// "Chú Nam là bên nội hay bên ngoại?", "Dì Thủy thuộc bên nào?". Trước đây đếm số đời cả họ hoặc không hiểu.
// Đọc chữ có dấu (accentMatch). Handler: kinFactsHandler.js.
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, isSelf } = require('./accentMatch');

const HOW_MANY = '(?:mấy|bao nhiêu) (?:đời|thế hệ)';
const DISTANCE = [
    words(`^(?<a>.+?) (?:và|với) (?<b>.+?) (?:thì )?(?:cách nhau|cách|chênh nhau|hơn kém nhau|hơn nhau) ${HOW_MANY}$`),
    words(`^(?<a>.+?) (?:cách|chênh|hơn|kém) (?<b>.+?) ${HOW_MANY}$`),
];
// "Tôi cách cụ tổ mấy đời" là câu hỏi đời của một người (parseStatsCount).
const FOUNDER = words('^(?:cụ tổ|thủy tổ|ông tổ|đời đầu)$');
const UPPER = '(?:vai (?:trên|dưới|lớn|nhỏ|cao|thấp)(?: hơn)?|(?:lớn|nhỏ|cao|thấp|trên|dưới) vai(?: hơn)?|bề trên|bề dưới|vai vế (?:cao|lớn|trên)(?: hơn)?|vai (?:anh|chị|em|chú|bác|cô|ông|bà|cháu))';
const SENIORITY = [
    words(`^(?:giữa )?(?<a>.+?) (?:và|với|hay) (?<b>.+?),? (?:thì )?ai (?:là |ở |có )?${UPPER}$`),
    words(`^ai (?:là |ở |có )?${UPPER},? (?:giữa )?(?<a>.+?) (?:hay|và|hay là) (?<b>.+?)$`),
];
const SIDE = [
    words('^(?<a>.+?) (?:là |thuộc |ở )?(?:người |họ hàng |bà con )?(?:bên|họ|đằng|phía) (?:nội hay(?: là)?(?: bên| họ| đằng| phía)? ngoại|ngoại hay(?: là)?(?: bên| họ| đằng| phía)? nội)(?:(?: của)? {self})?$'),
    words('^(?<a>.+?) (?:là |thuộc |ở )?(?:người |họ hàng |bà con )?(?:bên|đằng|phía) nào(?:(?: của)? {self})?$'),
];

const PLACE = words('\\b(?:nhà|nhà thờ|từ đường|mộ|quê|đâu|ai)\\b');

const side = (raw) => (isSelf(raw) ? { self: true, names: [] } : { self: false, names: makeNameAlternatives(raw.trim()) });
const firstMatch = (forms, text) => forms.map((form) => form.match(text)).find(Boolean);
const intent = (entities) => ({ intent: 'kin_facts', confidence: 0.86, graphOnly: true, entities });

function parseKinFacts(message) {
    const text = stripQuestionNoise(message);
    const oneSide = firstMatch(SIDE, text);
    if (oneSide) return isSelf(oneSide.groups.a) || PLACE.test(oneSide.groups.a) ? null : intent({ mode: 'side', a: { self: true, names: [] }, b: side(oneSide.groups.a) });
    const far = firstMatch(DISTANCE, text);
    const pair = far || firstMatch(SENIORITY, text);
    if (!pair) return null;
    const [a, b] = [side(pair.groups.a), side(pair.groups.b)];
    if ((a.self && b.self) || FOUNDER.test(pair.groups.b)) return null;
    return intent({ mode: far ? 'distance' : 'seniority', a, b });
}

module.exports = { parseKinFacts };
