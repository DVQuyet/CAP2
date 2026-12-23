// Thẻ quan hệ không được chỉ có chữ "Bạn" khi đường đi rỗng (mục 3.5).
const test = require('node:test');
const assert = require('node:assert/strict');
require('./setup.env');
const { ask } = require('../scripts/chatbot-e2e-check');
const { buildBreadcrumb, buildPathVisualizer } = require('../src/modules/chatbot/relationshipExplanationService');

test('tra ông nội theo tên vẫn trả đúng người, không tạo thẻ chỉ có chữ Bạn', async () => {
    const { status, body } = await ask('ông nội của Đinh Văn Nam là ai', 'empty-path');
    assert.equal(status, 200);
    assert.match(body.answer, /Đinh Văn Bình/);
    assert.deepEqual(body.relationshipPath, []);
    assert.equal(body.pathVisualizer, undefined);
});

test('không có cạnh thì nhãn quan hệ cũng không thể tạo thêm nút', () => {
    for (const relation of [null, {}, { relationshipPath: [], relationshipLabel: 'bản thân' }]) {
        assert.deepEqual(buildBreadcrumb(relation), []);
        assert.equal(buildPathVisualizer(relation), null);
    }
});

test('một cạnh đã nối hai nút, vẫn hiện đường quan hệ', () => {
    const path = buildPathVisualizer({ relationshipPath: ['father'] });
    assert.deepEqual(path.breadcrumb, ['Bạn', 'cha của bạn']);
    assert.equal(path.edges.length, 1);
});
