const test = require('node:test');
const assert = require('node:assert/strict');

const { words } = require('../src/modules/chatbot/intents/accentMatch');
const intentParser = require('../src/modules/chatbot/intentParserService');

const hall = words('\\b(?:nhà thờ|từ đường)\\b');

test('accentMatch: ba mức của text/pattern và mức câu trộn', () => {
    assert.equal(hall.match('Nhà thờ họ ở đâu').level, 1);
    assert.equal(hall.match('Nhả thờ họ ở đâu').level, 2);
    const plain = hall.match('nha tho ho o dau');
    assert.equal(plain.level, 3);
    assert.equal(plain.plainMatch, true);
    const mixed = hall.match('nha thờ họ ở đâu');
    assert.equal(mixed.mixed, true);
    assert.equal(mixed.confidence, 0.85);
});

test('accentMatch: từ mang dấu phải đúng có thanh / không thanh', () => {
    // "thơ" không thanh, "thờ" thanh huyền: không coi là một.
    assert.equal(hall.match('Nhà thơ họ ở đâu'), null);
    const ask = words('\\bcó phải\\b');
    assert.equal(ask.match('Cô phải đi không'), null);
    assert.ok(ask.match('co phải không'));
});

test('accentMatch: từ không dấu hợp lệ trong câu có dấu được hiểu đúng như đã gõ', () => {
    const grandma = words('^bà của tôi$');
    assert.ok(grandma.match('Bà của tôi'));
    // "ba" là từ hợp lệ (cha, số ba): không đọc thành "bà".
    assert.equal(grandma.match('ba của tôi'), null);
    // "cua" không phải từ hợp lệ khi không dấu: mở mức 3 cho riêng từ đó.
    assert.ok(grandma.match('Bà cua tôi'));
});

test('accentMatch: vị trí nhóm bắt tính trên câu gốc, giữ dấu và chữ hoa', () => {
    const status = words('^(?<name>.+?) (?:là )?con (?:ruột|nuôi) hay con (?:ruột|nuôi)$');
    assert.equal(status.match('Đinh Văn Phúc la con ruot hay con nuôi').groups.name, 'Đinh Văn Phúc');
    assert.equal(status.match('dinh van phuc la con ruot hay con nuoi').groups.name, 'dinh van phuc');
});

test('intentParserService: cờ CHATBOT_ACCENT_FIRST đọc mỗi lần gọi, hai chế độ đều trả ý định', () => {
    const saved = process.env.CHATBOT_ACCENT_FIRST;
    try {
        for (const flag of ['0', '1']) {
            process.env.CHATBOT_ACCENT_FIRST = flag;
            assert.equal(intentParser.parse('Gia phả có bao nhiêu người?').intent, 'stats_count');
            assert.equal(intentParser.parse('').intent, 'unknown');
        }
    } finally {
        if (saved === undefined) delete process.env.CHATBOT_ACCENT_FIRST;
        else process.env.CHATBOT_ACCENT_FIRST = saved;
    }
});
