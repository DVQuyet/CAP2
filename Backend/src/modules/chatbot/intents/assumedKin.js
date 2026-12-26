// "Con tôi gọi chú Nam là gì?", "Vợ tôi gọi cô Út là gì?": hỏi để dạy con, dặn vợ/chồng cách gọi. Gia phả thường chưa ghi
// người con hay vợ/chồng đó, trước đây trả "chưa tìm thấy con của bạn". Đọc chữ có dấu (accentMatch).
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, isSelf } = require('./accentMatch');

const ASKER = '(?:các |mấy )?(?<role>con|con trai|con gái|vợ|chồng|vợ chồng con|vợ sắp cưới|chồng sắp cưới)';
const FORM = words(`^(?:(?:mai mốt|mai này|sau này|sau) )?${ASKER}(?: của)? {self}(?: thì| nên| phải| sẽ| cần)* (?:gọi|kêu|xưng hô với) (?<target>.+?) (?:là gì|bằng gì|thế nào|như thế nào|ra sao|sao)(?: cho (?:đúng|phải))?$`);
const WIFE = words('^vợ');
const HUSBAND = words('^chồng');

function parseAssumedKin(message) {
    const found = FORM.match(stripQuestionNoise(message));
    if (!found) return null;
    const { role, target } = found.groups;
    if (isSelf(target)) return null;
    const kind = WIFE.test(role) ? 'vợ' : HUSBAND.test(role) ? 'chồng' : 'con';
    return { intent: 'assumed_kin', confidence: 0.86, graphOnly: true, entities: { role: kind, target: makeNameAlternatives(target) } };
}

module.exports = { parseAssumedKin };
