// "Bố của tôi", "bà cô Mai của tôi" -> "bố tôi", "bà cô Mai tôi": chỉ gộp khi phần trước "của" là cách gọi (hoặc danh xưng
// ghép + tên) và không có "của" khác ("bố của bố tôi" giữ nguyên cho parser chuỗi quan hệ). Hàm thuần, giữ nguyên dấu.
const { splitKinshipTerms } = require('../kinshipTermService');

const SELF_OF = /^(.+?)\s+(?:của|cua)\s+(tôi|toi|mình|minh|tui|tớ)$/i;
const [OF_WORD, TITLED] = [/(^|\s)(?:của|cua)(\s|$)/i, /^(?:ông|bà) (?:chú|bác|cô|dì|cậu|thím|mợ|dượng)$/u];

function collapseSelfOf(target) {
    const match = String(target || '').match(SELF_OF);
    if (!match || OF_WORD.test(match[1])) return target;
    const { terms, rest } = splitKinshipTerms(match[1]);
    const titled = terms.length === 1 && rest.length <= 2 && TITLED.test(terms[0].keys[0]);
    return terms.length && (!rest.length || titled) ? `${match[1]} ${match[2]}` : target;
}

module.exports = { collapseSelfOf };
