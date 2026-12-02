const test = require('node:test');
const assert = require('node:assert');
const { createClarificationRepository } = require('../src/modules/chatbot/clarificationRepository');
const memoryService = require('../src/modules/chatbot/conversationMemoryService');
const { buildClarification, chooseOption } = require('../src/modules/chatbot/clarificationService');
const { createClarificationResponses } = require('../src/modules/chatbot/clarificationResponses');
const flow = require('../src/modules/chatbot/clarificationFlow');

// DB giả trong bộ nhớ: hiểu đúng các câu lệnh của clarificationRepository; `clock.now` giả lập NOW().
function createFakeDb({ missingTables = false } = {}) {
    const clock = { now: 1_000_000 };
    const pending = new Map();
    const prefs = new Map();
    const db = {
        async query(sql, params = []) {
            if (missingTables) throw Object.assign(new Error('no table'), { code: 'ER_NO_SUCH_TABLE' });
            if (/^DELETE FROM chatbot_pending_clarifications WHERE account_id = \? AND expires_at/.test(sql)) {
                for (const [key, row] of pending) if (key.startsWith(`${params[0]}:`) && row.expires <= clock.now) pending.delete(key);
                return [{}];
            }
            if (/^INSERT INTO chatbot_pending_clarifications/.test(sql)) {
                pending.set(`${params[0]}:${params[1]}`, { payload: params[2], expires: clock.now + params[3] * 1000 });
                return [{}];
            }
            if (/^SELECT payload FROM chatbot_pending_clarifications/.test(sql)) {
                const row = pending.get(`${params[0]}:${params[1]}`);
                return [row && row.expires > clock.now ? [{ payload: row.payload }] : []];
            }
            if (/^DELETE FROM chatbot_pending_clarifications WHERE account_id = \? AND conversation_id/.test(sql)) {
                pending.delete(`${params[0]}:${params[1]}`);
                return [{}];
            }
            if (/^SELECT pref_value FROM chatbot_preferences/.test(sql)) {
                const value = prefs.get(`${params[0]}:${params[1]}`);
                return [value === undefined ? [] : [{ pref_value: value }]];
            }
            if (/^INSERT INTO chatbot_preferences/.test(sql)) {
                prefs.set(`${params[0]}:${params[1]}`, params[2]);
                return [{}];
            }
            throw new Error(`câu SQL lạ: ${sql}`);
        },
    };
    return { db, clock, pending, prefs };
}

const useFake = (options) => {
    const fake = createFakeDb(options);
    memoryService.setClarificationRepository(createClarificationRepository(() => fake.db));
    return fake;
};
const fakeRes = (turn) => ({ locals: { chatbotTurn: turn }, statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } });
const people = [
    { id: 11, name: 'Nguyễn Văn Hòa', generation: 3, birthYear: 1950, description: 'Nguyễn Văn Hòa (đời 3, sinh 1950)' },
    { id: 12, name: 'Nguyễn Văn Hoa', generation: 4, birthYear: 1975, description: 'Nguyễn Văn Hoa (đời 4, sinh 1975)' },
    { id: 13, name: 'Nguyễn Văn Hóa', generation: 5, birthYear: 2001, description: 'Nguyễn Văn Hóa (đời 5, sinh 2001)' },
];
const optionsOfPeople = () => people.map((item) => flow.personOption(item));
const resolve = (turn, message, choiceId = null, kinOrderContext = null) => flow.resolvePendingClarification({ turn, message, choiceId, kinOrderContext });
const pendingOf = (message, extra = {}) => ({ kind: 'ambiguous_person', subject: 'Hoa', message, options: optionsOfPeople(), candidates: [], ...extra });

test.afterEach(() => memoryService.setClarificationRepository(null));

test('dạng chung { kind, question, options } giữ label có dấu và bỏ phần detail', () => {
    const shared = buildClarification({ kind: 'ambiguous_person', question: 'Bạn muốn hỏi người nào?', options: optionsOfPeople() });
    assert.strictEqual(shared.kind, 'ambiguous_person');
    assert.deepStrictEqual(shared.options[0], { id: 11, label: 'Nguyễn Văn Hòa', hint: 'sinh 1950 · đời 3' });
    assert.ok(shared.options.every((item) => !('detail' in item)));
    assert.strictEqual(buildClarification({ kind: 'lạ' }).kind, 'ambiguous_person');
});

test('trả lời bằng số, thứ tự chữ, năm sinh, chữ có dấu; không dấu nhiều nghĩa thì không đoán', () => {
    const options = optionsOfPeople();
    assert.strictEqual(chooseOption('2', options).option.id, 12);
    assert.strictEqual(chooseOption('người thứ ba', options).option.id, 13);
    assert.strictEqual(chooseOption('sinh 1950', options).option.id, 11);
    assert.strictEqual(chooseOption('Hóa', options).option.id, 13);
    assert.strictEqual(chooseOption('hòa', options).option.id, 11);
    assert.strictEqual(chooseOption('hoa', options).option.id, 12, 'gõ đúng chữ không dấu của một người thì chọn người đó');
    const plain = chooseOption('hoa', [options[0], options[2]]);
    assert.strictEqual(plain.status, 'ambiguous');
    assert.strictEqual(plain.options.length, 2);
    assert.strictEqual(chooseOption('hôm nay trời đẹp', options).status, 'none');
    assert.strictEqual(chooseOption('4', options).status, 'none');
});

test('khởi động lại giữa câu hỏi lại và câu trả lời: câu chờ đọc lại từ DB và tiếp tục được', async () => {
    const fake = useFake();
    const turn = { memorySessionId: '9:1:s', conversationId: 5, accountId: 9, clanId: 1, message: 'Hoa là gì của tôi?', forced: null, pending: null };
    const responses = createClarificationResponses({ storeTurnAnswer: async () => 77 });
    const res = fakeRes(turn);
    await responses.ambiguityResponse(res, 'find_relationship', people.map((item) => ({ id: item.id, name: item.name, generation: item.generation, birth_date: `${item.birthYear}-01-01` })), 'Hoa', null);
    assert.strictEqual(res.body.clarification.kind, 'ambiguous_person');
    assert.strictEqual(res.body.clarification.options.length, 3);
    assert.strictEqual(fake.pending.size, 1);

    // "Khởi động lại": mất sạch bộ nhớ tiến trình, lượt mới có đối tượng turn mới.
    memoryService.clearConversationMemory(turn.memorySessionId);
    assert.strictEqual(memoryService.getConversationMemory(turn.memorySessionId), null);
    const nextTurn = { memorySessionId: '9:1:s', conversationId: 5, accountId: 9, forced: null };
    const resolution = await resolve(nextTurn, 'số 2');
    assert.strictEqual(resolution.option.id, 12);
    assert.strictEqual(resolution.message, 'Hoa là gì của tôi?');
    assert.deepStrictEqual(nextTurn.forced, { personId: 12, subject: 'Hoa' });
    assert.strictEqual(fake.pending.size, 0, 'trả lời xong thì xóa câu chờ');

    // Cùng hội thoại nhắc lại tên đó: nhớ lựa chọn, không hỏi lại.
    assert.strictEqual(flow.rememberedPersonFor('9:1:s', 'Hoa có mấy con?').personId, 12);
    assert.strictEqual(flow.rememberedPersonFor('9:1:s', 'Lan có mấy con?'), null);
});

test('chip gửi clarificationChoice; câu chờ quá hạn hoặc của hội thoại/tài khoản khác không dùng được', async () => {
    const fake = useFake();
    const turn = { memorySessionId: 'a', conversationId: 5, accountId: 9, message: 'Hoa là ai?', forced: null };
    await memoryService.savePendingClarification(turn, pendingOf('Hoa là ai?'));
    assert.strictEqual((await resolve({ memorySessionId: 'b', conversationId: 6, accountId: 9, forced: null }, '1')).pending, null);
    assert.strictEqual((await resolve({ memorySessionId: 'c', conversationId: 5, accountId: 10, forced: null }, '1')).pending, null);

    fake.clock.now += 31 * 60 * 1000;
    assert.strictEqual((await resolve({ ...turn, memorySessionId: 'd', forced: null }, '1')).pending, null, 'quá 30 phút thì hết hạn');

    await memoryService.savePendingClarification(turn, pendingOf('Hoa là ai?'));
    const byChip = await resolve({ ...turn, forced: null }, 'Tôi chọn Nguyễn Văn Hóa', 13);
    assert.strictEqual(byChip.option.id, 13);
    assert.strictEqual((await resolve({ ...turn, forced: null }, 'x', 13)).pending, null, 'đã xóa sau lần trả lời trước');
});

test('chưa chạy migration (bảng chưa có): dùng bộ nhớ tiến trình thay thế, không lỗi', async () => {
    useFake({ missingTables: true });
    const turn = { memorySessionId: 'm1', conversationId: 5, accountId: 9, message: 'Hoa là ai?', forced: null };
    await memoryService.savePendingClarification(turn, pendingOf('Hoa là ai?'));
    const resolution = await resolve({ ...turn, forced: null }, '3');
    assert.strictEqual(resolution.option.id, 13);
    assert.strictEqual(await memoryService.getAccountPreference(9, 'kin_order_interp'), null);
});

test('thứ bậc Nam/Bắc: chọn một người thì nhớ cách hiểu theo tài khoản, lần sau không hỏi lại', async () => {
    const fake = useFake();
    assert.strictEqual(await flow.preferredKinOrderInterp(9), null);
    const turn = { memorySessionId: 'k1', conversationId: 5, accountId: 9, forced: null };
    const options = [
        { ...flow.personOption(people[0], 'con thứ 1/3'), interps: ['south'] },
        { ...flow.personOption(people[1], 'con thứ 2/3'), interps: ['north'] },
    ];
    await memoryService.savePendingClarification(turn, { kind: 'ambiguous_birth_order', subject: 'chú hai', message: 'Chú hai là ai?', options, candidates: [], kinOrder: { kind: 'num', kin: 'chú', n: 1 } });
    const kinCtx = { order: null, interp: 'both', pinnedId: null };
    const resolution = await resolve(turn, '2', null, kinCtx);
    assert.strictEqual(resolution.option.id, 12);
    assert.strictEqual(kinCtx.pinnedId, 12);
    assert.strictEqual(fake.prefs.get('9:kin_order_interp'), 'north');
    assert.strictEqual(await flow.preferredKinOrderInterp(9), 'north');
    assert.strictEqual(await flow.preferredKinOrderInterp(10), null, 'tài khoản khác không bị ảnh hưởng');
});

test('từ mơ hồ: trả lời bằng chữ có dấu gửi lại câu đã chọn và nhớ trong hội thoại', async () => {
    useFake();
    const payload = {
        intent: 'find_by_kinship', needsClarification: true,
        suggestions: [{ type: 'quick_question', text: 'Bà cố của tôi là ai?' }, { type: 'quick_question', text: 'Bà cô của tôi là ai?' }],
        clarification: buildClarification({ kind: 'ambiguous_term', question: 'Bạn muốn hỏi xưng hô nào?', options: [{ id: 1, label: 'Bà cố', hint: 'Lê Thị A' }, { id: 2, label: 'Bà cô', hint: 'Lê Thị B' }] }),
        clarificationTerms: ['bà cố', 'bà cô'],
        clarificationTermsKey: flow.termsKey(['bà cố', 'bà cô']),
    };
    const turn = { memorySessionId: 't1', conversationId: 5, accountId: 9, forced: null };
    await flow.persistPendingFromPayload(turn, payload, 'ba co cua toi la ai');
    assert.ok(!('clarificationTerms' in payload), 'không lộ trường nội bộ ra client');
    const resolution = await resolve(turn, 'bà cô');
    assert.strictEqual(resolution.option.id, 2);
    assert.strictEqual(resolution.message, 'Bà cô của tôi là ai?');
    assert.strictEqual(flow.rememberedTerm('t1', ['bà cố', 'bà cô']), 'bà cô');
    assert.strictEqual(flow.rememberedTerm('t2', ['bà cố', 'bà cô']), null);
});

function pendingNames() {
    const candidates = [people[2], { id: 14, name: 'Lê Mai' }, people[0]];
    return pendingOf('Hoa là ai?', { candidates, options: candidates.map((item) => flow.personOption(item)) });
}

test('hoa thu hẹp danh sách, qua khởi động lại vẫn chọn được Hòa cho câu gốc', async () => {
    useFake();
    const turn = { memorySessionId: 'narrow', accountId: 9, conversationId: 5 };
    await memoryService.savePendingClarification(turn, pendingNames());
    const first = await resolve(turn, 'hoa');
    assert.strictEqual(first.clarification.question, 'Ý bạn là người nào?');
    assert.deepStrictEqual(first.clarification.options.map(({ id }) => id), [13, 11]);
    memoryService.clearConversationMemory(turn.memorySessionId);
    const next = { ...turn, pending: null };
    const stored = await memoryService.loadPendingClarification(next);
    assert.deepStrictEqual(stored.candidates.map(({ id }) => id), [13, 11]);
    assert.deepStrictEqual(stored.options.map(({ id }) => id), [13, 11]);
    const chosen = await resolve(next, 'Hòa');
    assert.strictEqual(chosen.message, 'Hoa là ai?');
    assert.strictEqual(next.forced.personId, 11);
    assert.strictEqual(await memoryService.loadPendingClarification(next), null);
});

test('trả lời không dấu khớp duy nhất thì chọn ngay', async () => {
    useFake();
    const turn = { memorySessionId: 'unique', accountId: 9, conversationId: 5 };
    await memoryService.savePendingClarification(turn, pendingNames());
    const result = await resolve(turn, 'le mai');
    assert.strictEqual(result.option.id, 14);
    assert.strictEqual(result.message, 'Hoa là ai?');
});

test('tin nhắn không khớp bỏ câu chờ và được xử lý như câu mới', async () => {
    useFake();
    const turn = { memorySessionId: 'unmatched', accountId: 9, conversationId: 5 };
    await memoryService.savePendingClarification(turn, pendingNames());
    const result = await resolve(turn, 'Ai là cha tôi?');
    assert.strictEqual(result.option, null);
    assert.strictEqual(result.clarification, undefined);
    assert.strictEqual(result.message, 'Ai là cha tôi?');
    assert.strictEqual(await memoryService.loadPendingClarification(turn), null);
});
