const test = require('node:test');
const assert = require('node:assert/strict');

test('"mợ" chưa rõ vùng: hỏi lại một lần, hội thoại mới cùng tài khoản không hỏi lại', async () => {
    const { ask } = require('../scripts/chatbot-e2e-check');
    const first = await ask('Mợ tôi tên gì?', 'mo-lan-1', 'accent');
    assert.match(first.body.answer, /"mợ" \(Lý Thị Mơ\) hay "mẹ" \(Phạm Thị Hòa\)/);
    const picked = await ask('2', 'mo-lan-1', 'accent');
    assert.match(picked.body.answer, /Phạm Thị Hòa/);
    const next = await ask('Mợ tôi là ai?', 'mo-lan-2', 'accent');
    assert.doesNotMatch(next.body.answer, /Bạn muốn hỏi/);
    assert.match(next.body.answer, /Phạm Thị Hòa/, 'nhớ lựa chọn "mẹ" theo tài khoản');
});

test('dòng họ ghi rõ vùng thì theo vùng, không dùng lựa chọn cũ của tài khoản', async () => {
    const { ask } = require('../scripts/chatbot-e2e-check');
    const south = await ask('Mợ tôi tên gì?', 'mo-nam', 'accentSouth');
    assert.match(south.body.answer, /mợ của bạn là: Lý Thị Mơ/);
    const order = await ask('chú năm tên gì', 'chu-nam-bac', 'leNorth');
    assert.match(order.body.answer, /chú năm của bạn là: Lê Văn Út/);
});

test('regionalChoice: vùng trước, rồi tài khoản; thứ bậc "mợ ba" không mơ hồ', async () => {
    const memory = require('../src/modules/chatbot/conversationMemoryService');
    const choice = require('../src/modules/chatbot/regionalChoice');
    const { runWithKinOrder } = require('../src/modules/chatbot/kinshipBirthOrder');
    const prefs = new Map();
    memory.setClarificationRepository({
        getPreference: async ({ accountId, key }) => ({ available: true, value: prefs.get(`${accountId}:${key}`) ?? null }),
        setPreference: async ({ accountId, key, value }) => { prefs.set(`${accountId}:${key}`, value); return { available: true }; },
    });
    let region = null;
    choice.setClanRegionRepository({ explicitRegion: async () => region });
    try {
        const terms = ['mợ', 'mẹ'];
        assert.equal(await choice.regionalTermChoice({ clanId: 1, accountId: 5, terms }), null);
        await choice.rememberTermChoice({ memorySessionId: 's', accountId: 5 }, 'ambiguous_term:mẹ|mợ', 'mẹ');
        assert.equal(prefs.get('5:regional_term:mợ'), 'mẹ');
        assert.equal(await choice.regionalTermChoice({ clanId: 1, accountId: 5, terms }), 'mẹ');
        assert.equal(await choice.regionalTermChoice({ clanId: 1, accountId: 6, terms }), null, 'tài khoản khác');
        region = 'south';
        assert.equal(await choice.regionalTermChoice({ clanId: 1, accountId: 5, terms }), 'mợ');
        assert.equal(await choice.regionalKinOrderInterp(1, 5), 'south');
        region = null;
        const order = { kin: 'mợ', word: 'ba', kind: 'num', n: 2, south: true };
        assert.equal(await runWithKinOrder(order, () => choice.regionalTermChoice({ clanId: 1, accountId: 5, terms })), 'mợ');
        await choice.rememberTermChoice({ memorySessionId: 's', accountId: 5 }, 'ambiguous_term:bà|cha', 'bà');
        assert.equal(prefs.has('5:regional_term:bà'), false, 'từ không theo vùng chỉ nhớ trong hội thoại');
    } finally {
        choice.setClanRegionRepository(null);
        memory.setClarificationRepository(null);
    }
});
