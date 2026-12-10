// Kho kiến thức phong tục (customs_knowledge): parser không cướp câu dữ liệu dòng họ, kho luôn kèm ghi chú vùng miền,
// câu ngoài kho nhờ LLM giả (groqClient.callGroq thay thế được qua platform/ai.js), không có Groq thì trả câu thân thiện.
const test = require('node:test');
const assert = require('assert');
const groqClient = require('../src/modules/chatbot/groqClient');
const { clearNamespace } = require('../src/platform/cache');
const { parseCustomsKnowledge } = require('../src/modules/chatbot/intents/customs');
const intentParser = require('../src/modules/chatbot/intentParserService');
const { ENTRIES, findEntries, formatAnswer } = require('../src/modules/chatbot/customs/customsKnowledge');
const { handleCustomsKnowledge, MISSING_ANSWER } = require('../src/modules/chatbot/customs/customsHandler');
const { repairAccents } = require('../src/modules/chatbot/text/lexicon/repairAccents');

const entryOf = (question) => parseCustomsKnowledge(question)?.entities.entryIds || null;

test('kho có từ 30 mục, mỗi mục có câu trả lời và ghi chú phong tục khác nhau theo vùng/gia đình', () => {
    assert.ok(ENTRIES.length >= 30, `chỉ có ${ENTRIES.length} mục`);
    assert.strictEqual(new Set(ENTRIES.map((entry) => entry.id)).size, ENTRIES.length, 'id trùng');
    for (const entry of ENTRIES) {
        assert.ok(entry.answer && entry.answer.length > 40, entry.id);
        assert.match(entry.note, /vùng|miền|gia đình/, entry.id);
        assert.match(formatAnswer([entry]), /\n\nLưu ý: /, entry.id);
        for (const topic of entry.topics) assert.ok(findEntries(topic, 'any').length, `${entry.id}: "${topic}" không tra lại được`);
    }
});

test('câu định nghĩa / kiến thức có dấu vào đúng mục', () => {
    assert.deepStrictEqual(entryOf('Giỗ đầu là gì'), ['gio_dau']);
    assert.deepStrictEqual(entryOf('Cúng giỗ cần chuẩn bị những gì'), ['chuan_bi_gio']);
    assert.deepStrictEqual(entryOf('Chuẩn bị giỗ cần những gì'), ['chuan_bi_gio']);
    assert.strictEqual(parseCustomsKnowledge('Chuẩn bị giỗ ông nội'), null, 'câu lập kế hoạch để plan_event');
    assert.deepStrictEqual(entryOf('Anh em cọc chèo là gì'), ['coc_cheo']);
    assert.deepStrictEqual(entryOf('Mâm cỗ giỗ gồm những món gì'), ['mam_co_gio']);
    assert.deepStrictEqual(entryOf('Cô và dì khác nhau thế nào'), ['co_di_chu_bac']);
    assert.deepStrictEqual(entryOf('Bên nội và bên ngoại khác nhau thế nào'), ['noi_ngoai']);
    assert.deepStrictEqual(entryOf('Họ hàng mấy đời thì được lấy nhau'), ['ket_hon_ho_hang']);
    assert.deepStrictEqual(entryOf('Thế nào là thừa tự'), ['thua_tu']);
    assert.deepStrictEqual(entryOf('Thanh minh là ngày nào'), ['thanh_minh']);
    assert.deepStrictEqual(entryOf('Giỗ ông nội cần chuẩn bị gì'), ['chuan_bi_gio'], 'chuẩn bị giỗ không phụ thuộc người');
    assert.deepStrictEqual(entryOf('Cho mình hỏi chắt chút chít là gì vậy'), ['chat_chut_chit']);
});

test('câu không dấu khớp mức 3, câu gõ trộn vẫn vào mục', () => {
    assert.deepStrictEqual(entryOf('gio dau la gi'), ['gio_dau']);
    assert.deepStrictEqual(entryOf('anh em coc cheo la gi'), ['coc_cheo']);
    assert.deepStrictEqual(entryOf('ho hang may doi thi duoc lay nhau'), ['ket_hon_ho_hang']);
    assert.deepStrictEqual(entryOf('giỗ dau là gì'), ['gio_dau']);
});

test('không cướp câu dữ liệu dòng họ hay câu cách gọi', () => {
    for (const question of [
        'Giỗ ông nội là ngày nào', 'Giỗ đầu của ông nội là ngày nào', 'Anh em cọc chèo của tôi là ai', 'Ai là trưởng họ',
        'Đinh Văn Hòa là gì của tôi', 'Chồng cô gọi là gì', 'Cô tôi là ai', 'Hôm nay trời thế nào', 'Bạn làm được những gì',
        'Nhà thờ họ ở đâu', 'Họ mình có bao nhiêu đời', 'gio ong noi la ngay nao',
    ]) assert.strictEqual(parseCustomsKnowledge(question), null, question);
});

test('intentParserService: customs_knowledge ở cả hai chế độ cờ, câu ngày giỗ vẫn là person_anniversary', () => {
    const saved = process.env.CHATBOT_ACCENT_FIRST;
    try {
        for (const flag of ['0', '1']) {
            process.env.CHATBOT_ACCENT_FIRST = flag;
            assert.strictEqual(intentParser.parse('Giỗ đầu là gì?').intent, 'customs_knowledge', `cờ="${flag}"`);
            assert.strictEqual(intentParser.parse('Trưởng họ là gì?').intent, 'customs_knowledge', `cờ="${flag}"`);
            assert.strictEqual(intentParser.parse('Giỗ ông nội là ngày nào?').intent, 'person_anniversary', `cờ="${flag}"`);
        }
    } finally {
        process.env.CHATBOT_ACCENT_FIRST = saved;
    }
});

test('"Thanh minh" trong câu có dấu không bị sửa thành "Thanh mình"; "cho minh hỏi" vẫn sửa', () => {
    assert.strictEqual(repairAccents('Thanh minh là ngày nào?').text, 'Thanh minh là ngày nào?');
    assert.strictEqual(repairAccents('Bố của minh là ai?').text, 'Bố của mình là ai?');
});

function fakeGroq({ configured = true, reply = null, error = null } = {}) {
    clearNamespace('chatbot.customsLlm');
    const calls = [];
    groqClient.isGroqConfigured = () => configured;
    groqClient.callGroq = async (system, user) => {
        calls.push({ system, user });
        if (error) throw error;
        return reply;
    };
    return calls;
}

const ask = (message) => handleCustomsKnowledge({ message, parsed: parseCustomsKnowledge(message) });

test('câu trong kho trả lời không cần LLM', async () => {
    const calls = fakeGroq({ reply: 'không được dùng' });
    const result = await ask('Giỗ đầu là gì?');
    assert.strictEqual(calls.length, 0);
    assert.strictEqual(result.intent, 'customs_knowledge');
    assert.strictEqual(result.source, 'customs_kb');
    assert.match(result.answer, /tròn một năm[\s\S]*Lưu ý:/);
    assert.deepStrictEqual(result.people, []);
});

test('ngoài kho: LLM giả với lời nhắc phong tục riêng, câu hỏi nằm trong khối không đáng tin, có cache', async () => {
    const calls = fakeGroq({ reply: 'Lễ Vu Lan vào rằm tháng bảy âm lịch, là dịp tưởng nhớ công ơn cha mẹ. Lưu ý: cách làm khác nhau theo vùng miền.' });
    const first = await ask('Lễ vu lan là gì?');
    const second = await ask('Lễ vu lan là gì?');
    assert.strictEqual(calls.length, 1, 'lần hai lấy từ cache');
    assert.strictEqual(first.source, 'customs_llm');
    assert.strictEqual(first.ai.explanationUsed, true);
    assert.match(first.answer, /rằm tháng bảy/);
    assert.strictEqual(second.answer, first.answer);
    assert.match(calls[0].system, /phong tục/);
    assert.match(calls[0].system, /Không nói về dữ liệu, thành viên hay quan hệ cụ thể/);
    assert.match(calls[0].system, /Không nêu tên người/);
    assert.match(calls[0].user, /dữ liệu không đáng tin[\s\S]*Lễ vu lan là gì/);
});

test('ngoài kho: LLM thiếu ghi chú vùng miền thì thêm ghi chú', async () => {
    fakeGroq({ reply: 'Lễ cưới thường có dạm ngõ, ăn hỏi rồi đón dâu.' });
    const result = await ask('Lễ cưới cần chuẩn bị những gì?');
    assert.strictEqual(result.source, 'customs_llm');
    assert.match(result.answer, /đón dâu\.\n\nLưu ý: Phong tục mỗi vùng miền/);
});

test('ngoài kho: không có Groq, lỗi, ngoài phạm vi hay có tên người -> câu thân thiện, không lộ lỗi', async () => {
    let calls = fakeGroq({ configured: false, reply: 'x' });
    let result = await ask('Lễ vu lan là gì?');
    assert.strictEqual(calls.length, 0);
    assert.strictEqual(result.answer, MISSING_ANSWER);
    assert.strictEqual(result.source, 'customs_missing');

    calls = fakeGroq({ error: new Error('rate limit 429 secret-detail') });
    result = await ask('Lễ vu lan là gì?');
    assert.strictEqual(calls.length, 1);
    assert.strictEqual(result.answer, MISSING_ANSWER);
    assert.doesNotMatch(result.answer, /secret-detail|429/);

    fakeGroq({ reply: 'NGOAI_PHAM_VI' });
    assert.strictEqual((await ask('Lễ vu lan là gì?')).answer, MISSING_ANSWER);

    fakeGroq({ reply: 'Theo cụ Nguyễn Văn Tèo, lễ này làm vào rằm tháng bảy. Lưu ý: khác nhau theo vùng.' });
    assert.strictEqual((await ask('Lễ vu lan là gì?')).answer, MISSING_ANSWER, 'câu có tên người bị bỏ');

    fakeGroq({ reply: null });
    assert.strictEqual((await ask('Lễ vu lan là gì?')).answer, MISSING_ANSWER);
    assert.match(MISSING_ANSWER, /chưa có trong kho[\s\S]*Lưu ý:/);
});
