// Câu hỏi kiến thức phong tục (mục C nhóm 1): "Giỗ đầu là gì?", "Cúng giỗ cần chuẩn bị những gì?",
// "Anh em cọc chèo là gì?", "Cô và dì khác nhau thế nào?", "Họ hàng mấy đời thì được lấy nhau?".
// Chỉ nhận câu hỏi định nghĩa/kiến thức chung; câu có người cụ thể ("Giỗ ông nội là ngày nào?",
// "Anh em cọc chèo của tôi là ai?") để parser dữ liệu dòng họ xử lý. Đọc chữ có dấu (accentMatch), không bỏ dấu.
// Trả { intent: 'customs_knowledge', entities: { entryIds, topic, frame } }; entryIds rỗng = ngoài kho, handler nhờ LLM.
const { toNFC } = require('../text/vietnameseText');
const { words, cutHead, cutTail } = require('./accentMatch');
const { findEntries, findByQuestion } = require('../customs/customsKnowledge');

const HEAD = words('^(?:(?:cho|để) (?:tôi|mình|em|cháu|tui|tớ|con) (?:hỏi|biết)(?: chút| với| thử)?|xin hỏi|hỏi chút|bạn ơi|bot ơi|trợ lý ơi|bạn cho (?:tôi|mình|em) hỏi|bạn có biết|bạn biết|ai biết|giải thích giúp (?:tôi|mình|em)|giúp (?:tôi|mình|em) hiểu)\\b');
const TAIL = words('(?: (?:vậy|thế|nhỉ|ạ|à|hả|nhé|bạn|bot|vậy bạn|thế bạn|ạ bạn))+$');

const DIFFER_END = '(?: (?:như thế nào|thế nào|ra sao|chỗ nào|ở đâu|ở điểm nào|điểm gì|gì|không))?$';
const FRAMES = [
    ['differ', words(`^(?<topic>.+?) (?:khác nhau|khác biệt nhau|khác gì nhau|có gì khác nhau|có gì khác|có khác nhau|khác nhau ở)${DIFFER_END}`)],
    ['differ', words('^(?<topic>.+?) (?:khác|khác với) (?<other>.+?) (?:như thế nào|thế nào|ra sao|chỗ nào|ở đâu|ở điểm nào)$')],
    ['differ', words('^(?:phân biệt|so sánh) (?<topic>.+)$')],
    ['define', words('^(?<topic>.+?) (?:là gì|là cái gì|là sao|nghĩa là gì|có nghĩa là gì|nghĩa là sao|có nghĩa gì|có ý nghĩa gì|ý nghĩa là gì|là thế nào|là như thế nào|được hiểu (?:là|như) thế nào|hiểu thế nào|hiểu như thế nào|là ý gì|là lễ gì|là ngày gì|là tục gì)$')],
    ['define', words('^(?:thế nào là|như thế nào là|thế nào được gọi là|thế nào gọi là|định nghĩa|giải thích(?: về)?|ý nghĩa của|ý nghĩa) (?<topic>.+)$')],
    ['prepare', words('^(?<topic>.+?) (?:cần|phải|nên) (?:chuẩn bị|sắm|sắm sửa|có|làm|cúng|mua|bày) (?:những |các )?(?:gì|những gì|thứ gì|món gì|lễ vật gì|đồ gì|việc gì)$')],
    ['prepare', words('^(?<topic>.+?) (?:gồm|bao gồm|có|cúng|bày|làm) (?:những |các )?(?:gì|thứ gì|món gì|lễ vật gì|đồ gì|những gì|việc gì|món nào)$')],
    ['prepare', words('^(?:cần |nên )?(?:chuẩn bị|sắm|sắm sửa) (?:những |các )?(?:gì|thứ gì|đồ gì|lễ vật gì|món gì) (?:cho|khi|để|lúc|trong) (?<topic>.+)$')],
    // "Chuẩn bị giỗ cần những gì?" (plan_event nhường câu này cho câu hỏi phong tục).
    ['prepare', words('^(?:chuẩn bị|sắm sửa|sắm|sửa soạn|đồ cúng|lễ vật|đồ lễ)(?: cho)? (?<topic>.+?) (?:cần|gồm|có|phải có|nên có|cần có) (?:những |các )?(?:gì|thứ gì|đồ gì|món gì|lễ vật gì)$')],
    ['when', words('^(?<topic>.+?) (?:(?:là|vào|làm|tổ chức|cúng|diễn ra|rơi vào|đi) )?(?:khi nào|lúc nào|bao giờ|ngày nào|tháng nào|hôm nào|dịp nào)$')],
    ['when', words('^(?:khi nào|lúc nào|bao giờ|ngày nào|tháng nào) (?:thì )?(?:(?:làm|đi|cúng|tổ chức|là|có) )?(?<topic>.+)$')],
    ['how', words('^(?<topic>.+?) (?:(?:làm|tổ chức|cúng|tiến hành|thực hiện|diễn ra) )?(?:như thế nào|thế nào|ra sao)$')],
    ['how', words('^cách (?:làm|tổ chức|cúng|chuẩn bị|sắm|sửa soạn) (?<topic>.+)$')],
];

const SEPARATOR = words('\\s*(?:,|/|\\bvà\\b|\\bvới\\b|\\bhay\\b|\\bhoặc\\b|\\bvs\\b)\\s*');
// Chủ đề nói tới người cụ thể hay dữ liệu của chính dòng họ: không phải câu kiến thức chung.
const PERSONAL = words('\\b(?:{self}|của|họ mình|họ ta|nhà mình|nhà tôi|dòng họ mình|gia đình mình|gia đình tôi|ấy|đó|này|kia)\\b');
const CALL_TERM_END = words('\\b(?:gọi|được gọi|xưng|xưng hô)$');
// Ngoài kho chỉ nhờ LLM khi chủ đề đúng là lễ tục (không nhận "gia phả có những gì", "dòng họ là gì").
const RITUAL = words('\\b(?:giỗ|cúng|lễ|tang|mộ|mả|thờ|tế|phong tục|tục|hương|bàn thờ|bát hương|vàng mã|cưới|ăn hỏi|dạm ngõ|tết|rằm|mùng|đám|cỗ|văn khấn|khấn|tảo|cách gọi|xưng hô)\\b');
const FALLBACK_FRAMES = new Set(['define', 'differ', 'prepare', 'how']);
const MAX_TOPIC_WORDS = 9;

const hasCapitalName = (topic) => toNFC(topic).split(/\s+/).slice(1).some((word) => /^\p{Lu}/u.test(word));

function cleanQuestion(message) {
    let text = toNFC(String(message || '')).replace(/[?!.…]+$/g, '').replace(/\s+/g, ' ').trim();
    for (let round = 0; round < 2; round += 1) text = cutHead(text, HEAD).replace(/^[,\s]+/, '');
    return cutTail(text, TAIL);
}

function splitParts(topic) {
    const parts = [];
    let rest = toNFC(topic);
    for (let found = SEPARATOR.match(rest); found && found.end > found.start; found = SEPARATOR.match(rest)) {
        parts.push(rest.slice(0, found.start));
        rest = rest.slice(found.end);
    }
    parts.push(rest);
    return parts.map((part) => part.trim()).filter(Boolean);
}

// "Cô, dì, chú, bác", "cô và dì", "cô dì chú bác": mỗi phần phải là một chủ đề trong kho.
function differEntries(topic) {
    const whole = findEntries(topic, 'any');
    if (whole.length) return whole;
    let parts = splitParts(topic);
    if (parts.length < 2) parts = topic.split(/\s+/);
    if (parts.length < 2) return [];
    const found = parts.map((part) => findEntries(part, 'any')[0]);
    if (found.some((entry) => !entry)) return [];
    return [...new Set(found)];
}

function lookup(frame, topic) {
    if (frame === 'differ') return differEntries(topic);
    return findEntries(topic, frame);
}

function result(entries, topic, frame, confidence) {
    return {
        intent: 'customs_knowledge',
        confidence,
        entities: { entryIds: entries.map((entry) => entry.id), topic, frame },
    };
}

function parseCustomsKnowledge(message) {
    const text = cleanQuestion(message);
    if (!text) return null;
    const own = findByQuestion(text);
    if (own.length) return result(own, text, 'question', 0.9);
    for (const [frame, frameWords] of FRAMES) {
        const found = frameWords.match(text);
        if (!found) continue;
        const topic = [found.groups.topic, found.groups.other].filter(Boolean).join(' và ').trim();
        if (!topic) continue;
        // Chủ đề phải khớp trọn một tên gọi trong kho, nên câu có người cụ thể không lọt vào đây.
        const entries = lookup(frame, topic);
        if (entries.length) return result(entries, topic, frame, Math.min(0.9, found.confidence || 0.9));
        if (fallbackAllowed(frame, topic)) return result([], topic, frame, 0.6);
    }
    return null;
}

// Ngoài kho: chỉ câu kiến thức lễ tục chung, không nhắc người cụ thể, không phải câu hỏi cách gọi ("chồng cô gọi là gì").
function fallbackAllowed(frame, topic) {
    return FALLBACK_FRAMES.has(frame) && RITUAL.test(topic) && !PERSONAL.test(topic) && !CALL_TERM_END.test(topic)
        && !hasCapitalName(topic) && topic.split(/\s+/).length <= MAX_TOPIC_WORDS;
}

module.exports = { parseCustomsKnowledge, cleanQuestion };
