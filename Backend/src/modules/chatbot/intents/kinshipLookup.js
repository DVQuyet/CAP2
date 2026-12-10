// Tra theo một từ xưng hô: "Cô tôi là ai?", "Tôi có mấy anh trai?". Chuyển nguyên văn từ intents/legacy/kinship.js (L14).
// Đọc chữ có dấu qua kinshipTermService (bước L5); có xử lý riêng cho "ba co" không dấu.
const { withRegionalSenses, regionalNote } = require('../text/lexicon/regionalSenses');
const { splitKinshipTerms, normalizeAccented } = require('../kinshipTermService');
const { SELF_WORD_PATTERN, stripQuestionNoise } = require('./shared');

function parseKinshipLookup(message) {
    const text = normalizeAccented(stripQuestionNoise(message));
    const core = text
        .replace(/^(ai là|ai la)\s+/, '')
        .replace(/\s+(là ai|la ai|tên gì|ten gi|tên là gì|ten la gi|gồm những ai|gom nhung ai|gồm ai|gom ai|là những ai|la nhung ai|có những ai|co nhung ai|là người nào|la nguoi nao)$/, '')
        .trim();

    let fragment = null;
    let count = false;
    const countMatch = core.match(new RegExp(`^${SELF_WORD_PATTERN}\\s+(?:có|co)\\s+(?:mấy|may|bao nhiêu|bao nhieu)\\s+(.+?)(?:\\s+(?:không|khong))?$`));
    if (countMatch) {
        fragment = countMatch[1];
        count = true;
    } else {
        const ownerMatch = core.match(new RegExp(`^(.+?)\\s+(?:(?:của|cua)\\s+)?${SELF_WORD_PATTERN}$`));
        if (ownerMatch) fragment = ownerMatch[1];
    }
    if (!fragment) return null;
    fragment = fragment.replace(/^(người|nguoi)\s+/, '');

    // Đúng một từ xưng hô; chuỗi "em của ông nội tôi" để parser biểu thức quan hệ xử lý.
    const { terms, rest, accented } = splitKinshipTerms(fragment);
    if (terms.length !== 1 || rest.length) return null;
    let keys = withRegionalSenses(terms[0].keys); // "mợ" khác nghĩa theo vùng -> ["mợ", "mẹ"] (L12)
    // "ba co" gõ không dấu = "bà cố" (cụ) hoặc "bà cô" (em gái của ông nội): mơ hồ thật, để controller tra dữ liệu rồi hỏi lại.
    if (!accented && terms[0].text === 'ba co' && !keys.includes('cụ')) keys = ['cụ', ...keys];
    return {
        intent: 'find_by_kinship',
        confidence: 0.9,
        entities: {
            kinshipTerm: keys[0],
            ambiguousTerms: keys.length > 1 ? keys : null, ambiguityNote: regionalNote(keys),
            count,
            strict: Boolean(terms[0].strict),
        },
    };
}

module.exports = { parseKinshipLookup };
