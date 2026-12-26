// "Con tôi gọi chú Nam là gì?", "Vợ tôi gọi cô Út là gì?": hỏi để dạy con, dặn vợ/chồng cách gọi. Gia phả thường chưa ghi
// người con hay vợ/chồng đó, trước đây trả "chưa tìm thấy con của bạn". Đọc chữ có dấu (accentMatch).
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, isSelf } = require('./accentMatch');

// Một chủ thể ("con trai", "con dâu") hoặc nhiều chủ thể ghép ("vợ con tôi", "vợ tôi và con tôi", "vợ với các con tôi").
const ONE = '(?:các |mấy |đứa |hai |lũ |bọn )?(?:vợ chồng con(?: trai| gái)?|con dâu|con rể|con trai|con gái|con|vợ sắp cưới|chồng sắp cưới|vợ|chồng)(?: lớn| nhỏ| cả| út| đầu lòng)?';
const ASKER = `(?<asker>${ONE}(?:(?:(?: của)? {self})?(?: và| với| cùng|,) ${ONE}| con(?: cái)?)?)`;
const FORM = words(`^(?:(?:mai mốt|mai này|sau này|sau) )?${ASKER}(?: của)? {self}(?: đều| thì| nên| phải| sẽ| cần)* (?:gọi|kêu|xưng hô với) (?<target>.+?) (?:là gì|bằng gì|thế nào|như thế nào|ra sao|sao)(?: cho (?:đúng|phải))?$`);
// Thứ tự trong câu trả lời: vợ/chồng, con, con dâu, con rể. "con" chỉ tính khi không phải "con dâu", "con rể".
// "Vợ chồng con tôi" là đứa con và vợ/chồng nó: cả hai gọi theo đứa con.
const COUPLE = words('^vợ chồng con');
const ROLES = [['vợ', words('\\bvợ\\b')], ['chồng', words('\\bchồng\\b')], ['con', words('\\bcon\\b(?! dâu| rể)')], ['con dâu', words('\\bcon dâu\\b')], ['con rể', words('\\bcon rể\\b')]];
const IN_LAW_ROLES = ['con dâu', 'con rể'];

function parseAssumedKin(message) {
    const found = FORM.match(stripQuestionNoise(message));
    if (!found) return null;
    const { asker, target } = found.groups;
    const roles = COUPLE.test(asker) ? ['con'] : ROLES.filter(([, form]) => form.test(asker)).map(([role]) => role);
    if (!roles.length || (isSelf(target) && !(roles.length === 1 && IN_LAW_ROLES.includes(roles[0])))) return null;
    const self = isSelf(target);
    return { intent: 'assumed_kin', confidence: 0.86, graphOnly: true, entities: { role: roles[0], roles, targetIsSelf: self, target: self ? [] : makeNameAlternatives(target) } };
}

module.exports = { parseAssumedKin };
