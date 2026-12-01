const test = require('node:test');
const assert = require('node:assert/strict');
const { createClarificationRepository } = require('../src/modules/chatbot/clarificationRepository');
const { createPreferenceQuery } = require('../scripts/chatbot-e2e/preferenceQueries');

test('DB giả e2e nhớ và cập nhật cách hiểu Nam/Bắc theo tài khoản', async () => {
    const query = createPreferenceQuery();
    const repo = createClarificationRepository(() => ({ query }));
    const scope = { accountId: 9, key: 'kin_order_interp' };
    assert.equal((await repo.getPreference(scope)).value, null);
    for (const value of ['north', 'south']) {
        await repo.setPreference({ ...scope, value });
        assert.equal((await repo.getPreference(scope)).value, value);
    }
    assert.equal((await repo.getPreference({ ...scope, accountId: 10 })).value, null);
});

test('đã chọn cách hiểu ở hội thoại trước thì trả lời trực tiếp ở hội thoại mới', async () => {
    const { ask } = require('../scripts/chatbot-e2e-check');
    const first = await ask('chú năm tên gì', 'chon-cach-hieu', 'le');
    assert.match(first.body.answer, /Cách gọi "chú năm"/);
    const selected = await ask('2', 'chon-cach-hieu', 'le');
    assert.match(selected.body.answer, /Lê Văn Út/);
    const next = await ask('thím năm có mấy người con', 'hoi-lai-cung-tai-khoan', 'le');
    assert.match(next.body.answer, /con của Đỗ Thị Mận là: Lê Thị Na/);
});
