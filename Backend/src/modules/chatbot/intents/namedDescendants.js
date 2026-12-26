// Con cháu theo độ sâu của một người có tên (L15): "Chắt của cụ Đinh Công Thành gồm những ai?",
// "Cháu của ông Đinh Văn Hòa là những ai?", "chắt của cụ Thành", "chat cua cu dinh cong thanh gom nhung ai".
// Đọc bằng parser có dấu (text/relationshipParser.parseNamedRelationshipExpression), 
// không bỏ dấu. Chỉ nhận chuỗi đi xuống (con, cháu, chắt...). Bước
// "quan hệ của người có tên" trong controller đã trả lời trước nên parser này chỉ là đường dự phòng.
// Trả { intent: 'named_descendants', entities: { personName, terms, chain, readings? } }; handler: namedDescendantsHandler.js.
const { parseNamedRelationshipExpression, isKinOfSelf } = require('../text/relationshipParser');
const { words, isSelf } = require('./accentMatch');
const { stripQuestionNoise, TITLE_WORDS } = require('./shared');

const DOWN_EDGES = new Set(['child', 'son', 'daughter']);
// Phần tên còn dính chữ của câu hỏi ("ông Bình có bao nhiêu người"): không phải câu liệt kê con cháu.
const QUESTION_WORDS = words('\\b(?:bao nhiêu|mấy|có|không|chưa|sinh|mất|ở|đâu|nào|gì|ai|nhánh|đời)\\b');

const goesDown = (reading) => reading.chain.length > 0 && reading.chain.every((edge) => DOWN_EDGES.has(edge));

// "Cháu gái của ông Hưng là ai?", "Cháu nội trai của bà Hoa": cháu (đời thứ hai bên dưới) lọc theo giới tính.
const GRANDCHILD = words('^(?:ai là )?(?:các |những )?(?<kin>cháu(?: nội| ngoại)?) (?<gender>trai|gái) (?:của (?<name>.+?)|(?<me>tôi|mình|tui|tớ))(?: là ai| là những ai| gồm (?:những )?ai| gồm có ai| tên (?:là )?gì)?$');
// "Ông nội tôi có mấy cháu nội trai?"
const GRANDCHILD_COUNT = words('^(?<name>.+?) có (?:mấy|bao nhiêu) (?:người |đứa )?(?<kin>cháu(?: nội| ngoại)?) (?<gender>trai|gái)$');
const GIRL = words('^gái$');
const PATERNAL = words(' nội$');
const MATERNAL = words(' ngoại$');
// Khóa xưng hô luôn có dấu, kể cả khi câu gõ không dấu.
const grandchildKey = (typed) => (PATERNAL.test(typed) ? 'cháu nội' : MATERNAL.test(typed) ? 'cháu ngoại' : 'cháu');

function parseGrandchildByGender(message) {
    const text = stripQuestionNoise(message);
    const counted = GRANDCHILD_COUNT.match(text);
    const found = counted || GRANDCHILD.match(text);
    if (!found) return null;
    const typedName = (found.groups.me || found.groups.name).trim();
    const kinOfSelf = isKinOfSelf(typedName); // "cháu nội trai của ông nội tôi"
    const name = kinOfSelf ? typedName : typedName.replace(TITLE_WORDS, '').trim();
    const self = Boolean(found.groups.me) || isSelf(name);
    if (!name || (!self && QUESTION_WORDS.test(name))) return null;
    const kin = grandchildKey(found.groups.kin);
    return {
        intent: 'named_descendants',
        graphOnly: true,
        confidence: 0.84,
        entities: { personName: self ? '' : name, self, ...(kinOfSelf && { kinOfSelf }), terms: [kin], chain: ['child', 'child'], gender: GIRL.test(found.groups.gender) ? 2 : 1, ...(counted && { count: true }) },
    };
}

function parseNamedDescendants(message) {
    const grandchild = parseGrandchildByGender(message);
    if (grandchild) return grandchild;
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

module.exports = { parseNamedDescendants, parseGrandchildByGender };
