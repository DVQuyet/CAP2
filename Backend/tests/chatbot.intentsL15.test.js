// Parser các câu quan hệ còn thiếu (L15): "X gọi tôi là gì", "Tôi có họ hàng với X không", "Bên nội/ngoại tôi có ai".
// Mỗi câu phải ra cùng ý định ở cả hai chế độ cờ CHATBOT_ACCENT_FIRST (parser mới dùng chung cho hai chế độ).
const test = require('node:test');
const assert = require('node:assert/strict');

const intentParser = require('../src/modules/chatbot/intentParserService');

function withFlag(flag, fn) {
    const saved = process.env.CHATBOT_ACCENT_FIRST;
    process.env.CHATBOT_ACCENT_FIRST = flag;
    try {
        return fn();
    } finally {
        if (saved === undefined) delete process.env.CHATBOT_ACCENT_FIRST;
        else process.env.CHATBOT_ACCENT_FIRST = saved;
    }
}

const bothModes = (message) => ['0', '1'].map((flag) => withFlag(flag, () => intentParser.parse(message)));

// [câu, ý định, kiểm tra thêm]
const CASES = [
    ['Đinh Văn Hòa gọi tôi là gì?', 'reverse_relationship', (r) => r.entities.personName.includes('Đinh Văn Hòa') && r.graphOnly],
    ['dinh van hoa goi toi la gi', 'reverse_relationship', (r) => r.entities.personName.includes('dinh van hoa')],
    ['Ông nội gọi tôi là gì', 'reverse_relationship', (r) => r.entities.personName.includes('Ông nội tôi')],
    ['ong noi goi toi la gi', 'reverse_relationship', (r) => r.entities.personName.includes('ong noi toi')],
    ['Chú Nam kêu tôi bằng gì?', 'reverse_relationship', (r) => r.entities.personName.includes('Chú Nam')],
    ['Trần Văn Nam xưng hô với tôi thế nào?', 'reverse_relationship', (r) => r.entities.personName.includes('Trần Văn Nam')],
    ['toi goi tran van nam la gi', 'find_relationship', (r) => r.entities.targetName.includes('tran van nam') && r.entities.source === 'current_member'],
    ['Tôi có họ hàng gì với Phạm Văn Cường không?', 'kinship_check', (r) => r.entities.personASelf && r.entities.personBName.includes('Phạm Văn Cường')],
    ['toi co ho hang voi tran van khoi khong', 'kinship_check', (r) => r.entities.personBName.includes('tran van khoi')],
    ['Tôi với Đỗ Thị Hóa có họ hàng không?', 'kinship_check', (r) => r.entities.personASelf && r.entities.personBName.includes('Đỗ Thị Hóa')],
    ['Tôi có bà con gì với Lý Thị Mơ hông?', 'kinship_check', (r) => r.entities.personBName.includes('Lý Thị Mơ')],
    ['Vũ Thị Sáu có phải họ hàng của tôi không?', 'kinship_check', (r) => r.entities.personASelf && r.entities.personBName.includes('Vũ Thị Sáu')],
    ['Trần Văn Nam với Phạm Văn Cường có họ hàng không', 'kinship_check', (r) => !r.entities.personASelf && r.entities.personAName.includes('Trần Văn Nam')],
    ['Bên ngoại tôi có những ai?', 'family_side', (r) => r.entities.side === 'maternal' && !r.entities.countOnly],
    ['Bên nội tôi gồm những ai?', 'family_side', (r) => r.entities.side === 'paternal'],
    ['họ nội của tôi', 'family_side', (r) => r.entities.side === 'paternal'],
    ['ben ngoai toi co nhung ai', 'family_side', (r) => r.entities.side === 'maternal'],
    ['ben noi cua toi', 'family_side', (r) => r.entities.side === 'paternal'],
    ['Đằng nội tui có mấy người?', 'family_side', (r) => r.entities.side === 'paternal' && r.entities.countOnly],
    ['Ai là họ hàng bên ngoại của tôi', 'family_side', (r) => r.entities.side === 'maternal'],
    ['Bên ngoại của Trần Văn Khôi có những ai?', 'family_side', (r) => r.entities.side === 'maternal' && r.entities.personName.includes('Trần Văn Khôi')],
    ['ben noi cua tran van khoi co may nguoi', 'family_side', (r) => r.entities.countOnly && r.entities.personName.length > 0],
    ['Bên ngoại tôi có những ai?', 'family_side', (r) => !r.entities.personName],
    ['Bên nội của bố tôi có những ai?', 'family_side', (r) => r.entities.personName[0] === 'bố tôi'],
];

for (const [message, intent, check] of CASES) {
    test(`L15: "${message}" -> ${intent}`, () => {
        for (const result of bothModes(message)) {
            assert.equal(result.intent, intent);
            if (check) assert.ok(check(result), JSON.stringify(result));
        }
    });
}

test('L15: "tôi gọi tôi" và "người này gọi tôi" không thành câu hỏi người khác gọi mình', () => {
    for (const message of ['Tôi gọi tôi là gì?', 'Người này gọi tôi là gì?']) {
        for (const result of bothModes(message)) assert.notEqual(result.intent, 'reverse_relationship', message);
    }
});

test('L15: câu không hỏi danh sách bên nội/ngoại thì không nhận', () => {
    for (const message of ['Nhà ngoại tôi ở đâu?', 'Ông ngoại tôi là ai?', 'Bà nội tôi sinh năm nào?']) {
        for (const result of bothModes(message)) assert.notEqual(result.intent, 'family_side', message);
    }
});

test('L15: câu cũ giữ nguyên ý định', () => {
    for (const result of bothModes('Tôi gọi ông Bình là gì?')) assert.equal(result.intent, 'find_relationship');
    for (const result of bothModes('Tôi và Trần Văn Khôi có họ hàng gì không')) assert.equal(result.intent, 'compare_relationship');
    for (const result of bothModes('Trần Văn Nam với Phạm Văn Cường có họ với nhau không')) assert.equal(result.intent, 'compare_relationship');
});
