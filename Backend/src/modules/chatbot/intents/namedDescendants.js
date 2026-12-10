// Con cháu theo độ sâu của một người có tên (L15): "Chắt của cụ Đinh Công Thành gồm những ai?",
// "Cháu của ông Đinh Văn Hòa là những ai?", "chắt của cụ Thành", "chat cua cu dinh cong thanh gom nhung ai".
// Đọc bằng parser có dấu (text/relationshipParser.parseNamedRelationshipExpression), dùng ở cả hai chế độ cờ
// CHATBOT_ACCENT_FIRST; không bỏ dấu. Chỉ nhận chuỗi đi xuống (con, cháu, chắt...). Khi cờ bật, bước
// "quan hệ của người có tên" trong controller đã trả lời trước nên parser này chỉ là đường dự phòng.
// Trả { intent: 'named_descendants', entities: { personName, terms, chain, readings? } }; handler: namedDescendantsHandler.js.
const { parseNamedRelationshipExpression } = require('../text/relationshipParser');
const { words } = require('./accentMatch');

const DOWN_EDGES = new Set(['child', 'son', 'daughter']);
// Phần tên còn dính chữ của câu hỏi ("ông Bình có bao nhiêu người"): không phải câu liệt kê con cháu.
const QUESTION_WORDS = words('\\b(?:bao nhiêu|mấy|có|không|sinh|mất|ở|đâu|nào|gì|ai|nhánh|đời)\\b');

const goesDown = (reading) => reading.chain.length > 0 && reading.chain.every((edge) => DOWN_EDGES.has(edge));

function parseNamedDescendants(message) {
    const named = parseNamedRelationshipExpression(message);
    if (!named || !named.personName || QUESTION_WORDS.test(named.personName)) return null;
    const readings = named.readings || [named];
    if (!readings.every(goesDown)) return null;
    return {
        intent: 'named_descendants',
        graphOnly: true, // quan hệ do graph trả lời: planner không chuyển sang LLM
        confidence: named.confidence,
        entities: {
            personName: named.personName,
            terms: named.terms,
            chain: named.chain,
            ...(named.readings ? { readings: named.readings } : {}),
        },
    };
}

module.exports = { parseNamedDescendants };
