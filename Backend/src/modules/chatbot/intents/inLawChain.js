// Chuỗi xưng hô của người hỏi có dâu/rể (L15): "Em dâu của bố tôi là ai?", "Em rể của mẹ tôi là ai?",
// "chị dâu của bố tôi", "em dau cua bo toi la ai". Đọc bằng parser có dấu (text/relationshipParser),
// không bỏ dấu. Trả kế hoạch relationship_expression cùng dạng kế hoạch "rule_expression" của
// queryPlannerService, để handler sẵn có (handlePlannedRelationshipExpression) tra đồ thị theo resolveKinshipChain:
// câu không dấu nhiều cách đọc thì tra gia phả rồi trả lời hoặc hỏi lại như mọi chuỗi quan hệ khác.
// Câu một từ ("Anh rể tôi là ai?") đã do parseKinshipLookup hiểu, file này chỉ nhận chuỗi từ hai cách gọi.
const { parseRelationshipExpression } = require('../text/relationshipParser');
const { words } = require('./accentMatch');
const { makeNameAlternatives, stripQuestionNoise } = require('./shared');
const { GRANDCHILD_IN_LAWS } = require('../text/lexicon/words');

const IN_LAW = words('\\b(?:dâu|rể)\\b');
// Câu kết thúc ở người hỏi ("... bố tôi là ai?"); "... bố tôi sinh năm nào?" là câu hỏi thông tin người.
const ENDS_AT_SELF = words('\\b{self}(?: (?:là ai|tên gì|tên là gì|là những ai|gồm những ai|gồm ai|có những ai|là người nào))?$');

// "Cháu dâu của tôi là ai?", "Cháu rể tôi tên gì?": vợ của các cháu trai / chồng của các cháu gái của người hỏi.
// Bảng xưng hô chưa có hai từ này nên trả ý định find_spouse kèm ofKin; handlers/spouseOfKin.js tra đồ thị rồi liệt kê.
const IN_LAW_TERMS = `(?<kind>${GRANDCHILD_IN_LAWS.join('|')})`;
const WHO = '(?:là ai|tên gì|tên là gì|là những ai|gồm những ai|gồm ai|có những ai|là người nào)';
const GRANDCHILD_IN_LAW = words(`^(?:ai là )?(?:các |những )?${IN_LAW_TERMS}(?: của)? {self}(?: ${WHO})?$`);
const NAMED_GRANDCHILD_IN_LAW = words(`^(?:các |những )?${IN_LAW_TERMS} của (?<name>.+?) ${WHO}$`);
const COUNT_GRANDCHILD_IN_LAW = words(`^{self} có (?:mấy|bao nhiêu) ${IN_LAW_TERMS}(?: không)?$`);
const DAUGHTER_IN_LAW = words(`^${GRANDCHILD_IN_LAWS[0]}$`);

function parseGrandchildInLaw(text) {
    const count = COUNT_GRANDCHILD_IN_LAW.match(text);
    const found = count || GRANDCHILD_IN_LAW.match(text) || NAMED_GRANDCHILD_IN_LAW.match(text);
    if (!found) return null;
    const wife = DAUGHTER_IN_LAW.test(found.groups.kind);
    return {
        intent: 'find_spouse',
        graphOnly: true,
        confidence: 0.86,
        entities: {
            spouseType: wife ? 'wife' : 'husband',
            targetName: found.groups.name ? makeNameAlternatives(found.groups.name) : ['tôi'],
            ...(count && { count: true }),
            ofKin: { key: 'cháu', gender: wife ? 1 : 2, label: GRANDCHILD_IN_LAWS[wife ? 0 : 1], list: true },
        },
    };
}

function parseInLawChain(message) {
    const text = stripQuestionNoise(message);
    const grandchild = parseGrandchildInLaw(text);
    if (grandchild) return grandchild;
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
