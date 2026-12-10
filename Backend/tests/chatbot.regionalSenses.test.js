const test = require('node:test');
const assert = require('node:assert/strict');
const senses = require('../src/modules/chatbot/text/lexicon/regionalSenses');
const { collapseSelfOf } = require('../src/modules/chatbot/intents/selfOf');
const { createClanRegionRepository } = require('../src/modules/chatbot/clanRegionRepository');

test('"mợ" có hai nghĩa theo vùng, từ khác giữ nguyên', () => {
    assert.deepEqual(senses.withRegionalSenses(['mợ']), ['mợ', 'mẹ']);
    assert.deepEqual(senses.withRegionalSenses(['cô']), ['cô']);
    assert.deepEqual(senses.withRegionalSenses(['bà', 'cha']), ['bà', 'cha']);
    assert.equal(senses.regionalWordOf(['mẹ', 'mợ']), 'mợ');
    assert.equal(senses.regionalWordOf(['bà', 'cha']), null);
    assert.match(senses.regionalNote(['mợ', 'mẹ']), /khác nhau theo vùng/);
    assert.equal(senses.regionalNote(['bà', 'cha']), null);
});

test('chỉ một nghĩa của "mợ" có người: câu trả lời nói rõ đã hiểu theo nghĩa nào', () => {
    assert.match(senses.regionalReadingNote(['mợ', 'mẹ'], 'mẹ'), /hiểu "mợ" là mẹ[\s\S]*chưa ghi nhận mợ theo nghĩa vợ của cậu/);
    assert.match(senses.regionalReadingNote(['mợ', 'mẹ'], 'mợ'), /hiểu "mợ" là vợ của cậu/);
    assert.equal(senses.regionalReadingNote(['cụ', 'bà cô'], 'cụ'), null);
});

test('vùng dòng họ quyết định nghĩa khi vùng đó chỉ dùng một nghĩa', () => {
    assert.equal(senses.senseForRegion('mợ', 'south'), 'mợ');
    assert.equal(senses.senseForRegion('mợ', 'central'), 'mợ');
    assert.equal(senses.senseForRegion('mợ', 'north'), null, 'miền Bắc dùng cả hai nghĩa');
    assert.equal(senses.senseForRegion('mợ', null), null);
    assert.equal(senses.kinOrderInterpForRegion('south'), 'south');
    assert.equal(senses.kinOrderInterpForRegion('north'), 'north');
    assert.equal(senses.kinOrderInterpForRegion('central'), null);
    assert.equal(senses.kinOrderInterpForRegion('xyz'), null);
});

test('"X của tôi" gộp thành "X tôi" chỉ khi X toàn là cách gọi', () => {
    assert.equal(collapseSelfOf('Bố của tôi'), 'Bố tôi');
    assert.equal(collapseSelfOf('Ông nội của mình'), 'Ông nội mình');
    assert.equal(collapseSelfOf('ba cua toi'), 'ba toi');
    assert.equal(collapseSelfOf('Bố của bố tôi'), 'Bố của bố tôi');
    assert.equal(collapseSelfOf('Trần Văn Nam của tôi'), 'Trần Văn Nam của tôi');
    assert.equal(collapseSelfOf('Trần Văn Nam'), 'Trần Văn Nam');
});

test('chỉ nhận vùng ghi rõ trong genealogy_policy', async () => {
    const repoWith = (value) => createClanRegionRepository(() => ({ query: async () => [[{ genealogy_policy: value }]] }));
    assert.equal(await repoWith('{"region":"south"}').explicitRegion(1), 'south');
    assert.equal(await repoWith({ region: 'north' }).explicitRegion(1), 'north');
    assert.equal(await repoWith('{"lineage":"patrilineal"}').explicitRegion(1), null);
    assert.equal(await repoWith('{hỏng').explicitRegion(1), null);
    assert.equal(await repoWith(null).explicitRegion(1), null);
    assert.equal(await repoWith('{"region":"south"}').explicitRegion(0), null);
    const failing = createClanRegionRepository(() => ({ query: async () => { throw Object.assign(new Error('x'), { code: 'ER_BAD_FIELD_ERROR' }); } }));
    assert.equal(await failing.explicitRegion(1), null);
});

test('thứ bậc chỉ một cách đếm có người: câu nói rõ cách đếm', () => {
    const order = { kin: 'anh', word: 'ba', kind: 'num', n: 2, south: false };
    assert.equal(senses.kinOrderReadingNote(order, 'south'),
        'Tôi hiểu "anh ba" theo cách đếm miền Nam (con thứ 2); gia phả chưa có anh ba theo cách đếm miền Bắc (con thứ 3).');
    assert.match(senses.kinOrderReadingNote(order, 'north'), /theo cách đếm miền Bắc \(con thứ 3\); gia phả chưa có anh ba theo cách đếm miền Nam \(con thứ 2\)/);
    assert.equal(senses.kinOrderReadingNote(order, 'both'), null);
    assert.equal(senses.kinOrderReadingNote({ kin: 'chú', word: 'út', kind: 'youngest', n: null }, 'south'), null);
});
