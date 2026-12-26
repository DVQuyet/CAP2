// "Vì sao tôi gọi X là chú?": lấy cách gọi từ cây, câu hỏi gọi sai thì nói rõ; người bị ẩn thì không giải thích.
const test = require('node:test');
const assert = require('node:assert/strict');
const parser = require('../src/modules/chatbot/intentParserService');
const { withPathDetails } = require('../src/modules/chatbot/relationPathDetails');
const { DATASET, askProfile } = require('./helpers.profileClan');

test('nhận câu hỏi lý do, có dấu và không dấu', () => {
    const cases = ['Vì sao tôi gọi Trần Văn Vô là chú?', 'vi sao toi goi Trần Văn Vô la chu', 'Tại sao phải gọi Trần Văn Vô là chú?', 'Tại sao Trần Văn Vô là chú của tôi?'];
    for (const question of cases) {
        const { intent, entities } = parser.parse(question);
        assert.equal(intent, 'kinship_why', question);
        assert.ok(entities.person.names.includes('Trần Văn Vô'), question);
        assert.deepEqual(entities.termKeys, ['chú'], question);
    }
});

test('không cướp câu hỏi cách gọi, câu không phải xưng hô', () => {
    for (const question of ['Tôi gọi Trần Văn Vô là gì?', 'Vì sao Trần Văn Tổ là trưởng tộc của tôi?', 'Tại sao trời mưa?', 'Vì sao có ngày giỗ?', 'Trần Văn Vô là chú tôi à?']) {
        assert.notEqual(parser.parse(question).intent, 'kinship_why', question);
    }
});

test('đúng cách gọi thì giải thích; gọi sai thì nói cách gọi đúng; "bố" là "cha"', async () => {
    const right = await askProfile('Vì sao tôi gọi Trần Văn Vô là chú?');
    assert.equal(right.answer, 'Gọi là chú vì Trần Văn Vô là em trai của Trần Văn Lực (cha của bạn).');
    assert.deepEqual(right.payload.pathNodes.map(Number)[0], 9);
    assert.match((await askProfile('vi sao toi goi Trần Văn Vô la bac')).answer, /là chú của bạn chứ không phải "bác"/);
    assert.doesNotMatch((await askProfile('Tại sao Trần Văn Lực là bố tôi?')).answer, /không phải/);
});

test('người bị ẩn: không giải thích cho thành viên thường; chưa chọn hồ sơ thì mời chọn', async () => {
    const hidden = await askProfile('Vì sao tôi gọi Lê Thị Kín là dì?');
    assert.match(hidden.answer, /chưa tìm thấy/);
    assert.doesNotMatch(JSON.stringify(hidden.payload), /Kín|relationshipPath/);
    assert.equal((await askProfile('Vì sao tôi gọi Trần Văn Vô là chú?', { me: null })).payload.needsPersonSelection, true);
});

test('thẻ quan hệ không lặp lại lý do đã có trong câu trả lời', async () => {
    const { payload } = await askProfile('Vì sao tôi gọi Trần Văn Vô là chú?');
    const options = { clanId: DATASET.clanId, viewer: { canSeeSensitive: false }, viewerId: 9 };
    const same = await withPathDetails(payload, options);
    assert.equal(same.pathPeople.length, same.pathNodes.length);
    assert.equal(same.kinshipReason, undefined);
    assert.match((await withPathDetails({ ...payload, answer: 'Chú của bạn.' }, options)).kinshipReason, /^Gọi là chú/);
});
