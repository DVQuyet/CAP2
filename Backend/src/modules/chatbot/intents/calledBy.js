// "X gọi tôi là gì?", "Ông nội gọi tôi là gì?", "tran van hung goi toi la gi", "Chú Nam kêu tôi bằng gì?" (L15):
// người X xưng hô với người hỏi thế nào (chiều ngược của "X là gì của tôi"). Và "toi goi tran van nam la gi" không dấu:
// bản có dấu đã do parseCallTermQuestion hiểu, câu không dấu đi cùng handler find_relationship sẵn có.
// Đọc chữ có dấu (accentMatch), dùng ở cả hai chế độ cờ CHATBOT_ACCENT_FIRST; không bỏ dấu.
// graphOnly: quan hệ họ hàng do đồ thị trả lời, bộ lập kế hoạch không chuyển câu sang LLM.
const { splitKinshipTerms } = require('../kinshipTermService');
const { sentenceMode } = require('../text/vietnameseText');
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, isSelf } = require('./accentMatch');

const ASK_TAIL = '(?:là gì|bằng gì|là chi|bằng chi|thế nào|như thế nào|ra sao|sao)';
const CALLED_BY = words(`^(?<who>.+?)(?: thì| sẽ| phải)? (?:gọi|kêu|xưng hô với) {self} ${ASK_TAIL}$`);
const I_CALL = words(`^{self}(?: thì| phải)? (?:gọi|kêu) (?<target>.+?) ${ASK_TAIL}$`);
const THIS_PERSON = words('^(?:người này|người đó|người ấy)$');

// "Ông nội gọi tôi là gì": cách gọi đứng một mình là cách gọi của chính người hỏi ("ông nội tôi").
// Giữ cùng kiểu gõ với câu gốc: "ong noi" -> "ong noi toi" để bước tra xưng hô đọc như câu không dấu.
function ownedBySelf(who) {
    const { terms, rest } = splitKinshipTerms(who);
    if (!terms.length || rest.length) return who;
    return `${who} ${sentenceMode(who) === 'plain' ? 'toi' : 'tôi'}`;
}

function parseCalledByQuestion(message) {
    const text = stripQuestionNoise(message);
    const found = CALLED_BY.match(text);
    if (found) {
        const who = found.groups.who.trim();
        if (!who || isSelf(who) || THIS_PERSON.test(who)) return null;
        return {
            intent: 'reverse_relationship',
            confidence: 0.86,
            graphOnly: true,
            entities: { personName: makeNameAlternatives(ownedBySelf(who)) },
        };
    }
    const mine = I_CALL.match(text);
    if (!mine) return null;
    const target = mine.groups.target.trim();
    if (!target || isSelf(target) || THIS_PERSON.test(target)) return null;
    return {
        intent: 'find_relationship',
        confidence: 0.8,
        entities: { targetName: makeNameAlternatives(target), source: 'current_member' },
    };
}

module.exports = { parseCalledByQuestion };
