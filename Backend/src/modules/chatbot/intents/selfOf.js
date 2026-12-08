// "Bố của tôi", "mẹ của mình": "của" nằm giữa cách gọi và người hỏi không đổi nghĩa, viết lại thành "bố tôi"
// để parser thông tin một người hiểu giống câu không có "của". Chỉ gộp khi phần trước "của" toàn là cách gọi
// và không có "của" khác ("bố của bố tôi" giữ nguyên, để parser chuỗi quan hệ xử lý). Hàm thuần, giữ nguyên dấu.
const { splitKinshipTerms } = require('../kinshipTermService');

const SELF_OF = /^(.+?)\s+(?:của|cua)\s+(tôi|toi|mình|minh|tui|tớ)$/i;
const OF_WORD = /(^|\s)(?:của|cua)(\s|$)/i;

function collapseSelfOf(target) {
    const match = String(target || '').match(SELF_OF);
    if (!match || OF_WORD.test(match[1])) return target;
    const { terms, rest } = splitKinshipTerms(match[1]);
    return terms.length && !rest.length ? `${match[1]} ${match[2]}` : target;
}

module.exports = { collapseSelfOf };
