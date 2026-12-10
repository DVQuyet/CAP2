// Chuỗi xưng hô của người hỏi có dâu/rể (L15): "Em dâu của bố tôi là ai?", "Em rể của mẹ tôi là ai?",
// "chị dâu của bố tôi", "em dau cua bo toi la ai". Đọc bằng parser có dấu (text/relationshipParser), dùng ở cả hai chế độ
// cờ CHATBOT_ACCENT_FIRST; không bỏ dấu. Trả kế hoạch relationship_expression cùng dạng kế hoạch "rule_expression" của
// queryPlannerService, để handler sẵn có (handlePlannedRelationshipExpression) tra đồ thị theo resolveKinshipChain:
// câu không dấu nhiều cách đọc thì tra gia phả rồi trả lời hoặc hỏi lại như mọi chuỗi quan hệ khác.
// Câu một từ ("Anh rể tôi là ai?") đã do parseKinshipLookup hiểu, file này chỉ nhận chuỗi từ hai cách gọi.
const { parseRelationshipExpression } = require('../text/relationshipParser');
const { words } = require('./accentMatch');
const { stripQuestionNoise } = require('./shared');

const IN_LAW = words('\\b(?:dâu|rể)\\b');
// Câu kết thúc ở người hỏi ("... bố tôi là ai?"); "... bố tôi sinh năm nào?" là câu hỏi thông tin người.
const ENDS_AT_SELF = words('\\b{self}(?: (?:là ai|tên gì|tên là gì|là những ai|gồm những ai|gồm ai|có những ai|là người nào))?$');

function parseInLawChain(message) {
    const text = stripQuestionNoise(message);
    if (!IN_LAW.test(text) || !ENDS_AT_SELF.test(text)) return null;
    const expression = parseRelationshipExpression(message);
    if (expression.needsClarification || expression.base !== 'me' || !expression.chain.length) return null;
    if (expression.terms.length < 2) return null;
    return {
        intent: 'relationship_expression',
        graphOnly: true, // quan hệ do graph trả lời: planner không chuyển sang LLM
        confidence: expression.confidence,
        entities: {},
        ast: { base: 'me', steps: expression.chain },
        expression: expression.chain,
        terms: expression.terms,
        readings: expression.readings,
    };
}

module.exports = { parseInLawChain };
