// "X gọi tôi là gì?", "Ông nội gọi tôi là gì?", "tran van hung goi toi la gi", "Chú Nam kêu tôi bằng gì?" (L15):
// người X xưng hô với người hỏi thế nào (chiều ngược của "X là gì của tôi"). Và "toi goi tran van nam la gi" không dấu:
// bản có dấu đã do parseCallTermQuestion hiểu, câu không dấu đi cùng handler find_relationship sẵn có.
const { splitKinshipTerms } = require('../kinshipTermService');
const { sentenceMode } = require('../text/vietnameseText');
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, isSelf } = require('./accentMatch');

const ASK_TAIL = '(?:là gì|bằng gì|là chi|bằng chi|thế nào|như thế nào|ra sao|sao)';
const CALLED_BY = words(`^(?<who>.+?)(?: thì| sẽ| phải)? (?:gọi|kêu|xưng hô với) {self} ${ASK_TAIL}$`);
const GRANDCHILD = words('^(?<who>.+?) là cháu (?:gì|nội hay (?:cháu )?ngoại|ngoại hay (?:cháu )?nội) của {self}$');
const I_CALL = words(`^{self}(?: thì| phải)? (?:gọi|kêu) (?<target>.+?) ${ASK_TAIL}$`);
// "Vợ của Khôi tôi gọi là gì?": người được gọi đứng trước. Cách gọi đứng ngay trước "tôi" ("… bố tôi gọi là gì")
// thì "tôi" thuộc cụm đó, không phải người gọi.
const TARGET_I_CALL = words('^(?<target>.+? của .+?)(?: thì)? {self}(?: phải| nên| sẽ| cần)? (?:gọi|kêu) (?:là gì|bằng gì|là chi|bằng chi)$');
const endsWithKinTerm = (text) => {
    const last = splitKinshipTerms(text.split(/ (?:của|cua) /iu).pop());
    return last.terms.length > 0 && !last.rest.length;
};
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
    const grandchild = GRANDCHILD.match(text);
    const found = grandchild || CALLED_BY.match(text);
    if (found) {
        const who = found.groups.who.trim();
        if (!who || isSelf(who) || THIS_PERSON.test(who)) return null;
        return {
            intent: 'reverse_relationship',
            confidence: 0.86,
            graphOnly: true,
            entities: { personName: makeNameAlternatives(ownedBySelf(who)), ...(grandchild && { askGrandchild: true }) },
        };
    }
    const fronted = TARGET_I_CALL.match(text);
    const mine = I_CALL.match(text) || (fronted && !endsWithKinTerm(fronted.groups.target) ? fronted : null);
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
