const test = require('node:test');
const assert = require('node:assert/strict');
const {
    accentLevel, applyAccentScore, restoreAccents, runWithQuestion, typedWithAccents,
} = require('../src/modules/chatbot/text/nameMatch');

test('tên giống nhau khi bỏ dấu chỉ phân hạng khi câu hỏi có dấu', () => {
    const names = ['Hoa', 'Hóa', 'Hòa'];
    const scores = (query) => names.map((name) => applyAccentScore(0.9, query, [name]));
    assert.deepEqual(runWithQuestion('Hoa la ai', () => scores('Hoa')), [0.9, 0.9, 0.9]);
    const [plain, wrongTone, exact] = runWithQuestion('Hoà là ai', () => scores('HOÀ'.normalize('NFD')));
    assert.ok(exact > 0.98 && exact > wrongTone && exact > plain);
});

test('khớp thiếu chữ hoặc điểm nền thấp không vượt ngưỡng chắc chắn', () => {
    assert.deepEqual(accentLevel('Đinh Văn Hòa', ['Đinh', 'Hòa']), { level: 1, complete: false });
    assert.equal(applyAccentScore(0.9, 'Đinh Văn Hòa', ['Đinh', 'Hòa']), 0.9);
    assert.equal(applyAccentScore(0.85, 'Hòa', ['Hòa']), 0.85);
    assert.deepEqual(accentLevel('Hưng', ['Hùng']), { level: 3, complete: true });
    assert.equal(accentLevel('', ['Hòa']), null);
});

test('chỉ phục hồi cụm không dấu khi mọi lần xuất hiện có cùng cách đọc', () => {
    assert.equal(runWithQuestion('Hòa và Hoà', () => restoreAccents('hoa')), 'hòa');
    assert.equal(runWithQuestion('Hòa và Hóa', () => restoreAccents('hoa')), 'hoa');
    assert.equal(runWithQuestion('Chồng của bà tôi là ai?', () => restoreAccents('ba toi')), 'bà tôi');
    assert.equal(runWithQuestion('Hòa là ai?', () => restoreAccents('Hóa')), 'Hóa');
});

test('ngữ cảnh câu hỏi lồng nhau không rò sang lượt ngoài hoặc sau khi kết thúc', async () => {
    await runWithQuestion('Bà tôi là ai?', async () => {
        assert.equal(typedWithAccents('Hoa'), true);
        await runWithQuestion('ba toi la ai', async () => {
            await Promise.resolve();
            assert.equal(typedWithAccents('Hòa'), false);
        });
        assert.equal(typedWithAccents('Hoa'), true);
    });
    assert.equal(typedWithAccents('Hoa'), false);
    assert.equal(typedWithAccents('Hòa'), true);
});
