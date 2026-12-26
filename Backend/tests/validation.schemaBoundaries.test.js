const test = require('node:test');
const assert = require('node:assert/strict');
const { mockRes } = require('./helpers.mockDb');
const schemas = require('../src/shared/validation/schemas');

// Chỉ gọi middleware, không khởi động máy chủ hay chạy controller.
function check(schema, body, field = null, params = {}) {
    const req = { body, params };
    const res = mockRes();
    let calls = 0;
    schema(req, res, () => { calls++; });
    assert.equal(calls, field ? 0 : 1, res.body?.message);
    if (field) {
        assert.equal(res.statusCode, 400);
        assert.deepEqual(res.body.errors.map((error) => error.field), [field]);
    }
    return req.body;
}

test('đổi mã đăng nhập yêu cầu mã, cắt khoảng trắng trước khi xét giới hạn', () => {
    const code = 'a'.repeat(100);
    assert.deepEqual(check(schemas.oauthExchange, { code: ' ' + code + ' ' }), { code });
    check(schemas.oauthExchange, {}, 'code');
    check(schemas.oauthExchange, { code: [] }, 'code');
    check(schemas.oauthExchange, { code: code + 'x' }, 'code');
});

test('đăng ký và đặt lại mật khẩu đếm điểm mã, giữ khoảng trắng trong mật khẩu', () => {
    const password = ' ' + '🌳'.repeat(126) + ' ';
    for (const [schema, key] of [[schemas.register, 'password'], [schemas.resetPassword, 'new_password']]) {
        assert.equal(check(schema, { [key]: password })[key], password);
        check(schema, { [key]: password + 'x' }, key);
        check(schema, { [key]: {} }, key);
    }
    check(schemas.forgotPassword, { email: 'a'.repeat(255) }, 'email');
});

test('liên kết gia đình cho phép bỏ cha mẹ, từ chối mã lẻ và sai kiểu', () => {
    const family = check(schemas.createFamily, { father_id: null, mother_id: '8' });
    assert.deepEqual(family, { father_id: null, mother_id: 8 });
    check(schemas.linkRelations, { person_id: 3, parent_mother_id: -1 }, 'parent_mother_id');
    check(schemas.addFamilyChild, { child_id: '1.5' }, 'child_id', { familyId: '3' });
    check(schemas.updatePerson, { bio: 'á'.repeat(5001) }, 'bio', { id: 3 });
    check(schemas.createPerson, { display_name: [] }, 'display_name');
});

test('bỏ qua hồ sơ trùng yêu cầu cả hai mã người nguyên dương', () => {
    assert.deepEqual(check(schemas.dismissDuplicate, { person_a_id: '2', person_b_id: '3' }),
        { person_a_id: 2, person_b_id: 3 });
    check(schemas.dismissDuplicate, { person_a_id: 2 }, 'person_b_id');
    check(schemas.dismissDuplicate, { person_a_id: 0, person_b_id: 3 }, 'person_a_id');
    check(schemas.dismissDuplicate, { person_a_id: 2, person_b_id: [3] }, 'person_b_id');
});

test('ba loại giao dịch quỹ cùng kiểm tra hai biên số tiền và trường bắt buộc', () => {
    const note = 'Mua hoa'; // khoản chi bắt buộc có nội dung
    for (const schema of [schemas.fundIncome, schemas.fundExpense, schemas.fundReportPayment]) {
        assert.deepEqual(check(schema, { amount: '1', note }), { amount: 1, note });
        check(schema, { amount: 1_000_000_000_000, note });
        check(schema, { note }, 'amount');
        check(schema, { amount: 1_000_000_000_001, note }, 'amount');
        check(schema, { amount: 1.5, note }, 'amount');
    }
    check(schemas.fundExpense, { amount: 1, note, status: 'paid' }, 'status');
    check(schemas.fundReportPayment, { amount: 1, method: 'a'.repeat(51) }, 'method');
});

test('bài viết kiểm tra độ dài sau khi cắt khoảng trắng, cập nhật không chèn trường vắng', () => {
    const content = 'a'.repeat(50000);
    assert.deepEqual(check(schemas.postCreate, { content: ' ' + content }), { content });
    check(schemas.postCreate, { image_url: [] }, 'image_url');
    assert.deepEqual(check(schemas.postUpdate, { content: ' Tin ' }, null, { id: 9 }), { content: 'Tin' });
    check(schemas.postUpdate, { content: content + 'a' }, 'content', { id: 9 });
    check(schemas.postComment, { parent_id: -1 }, 'parent_id', { id: 9 });
});

test('lời mời và quyền tài khoản kiểm tra vai trò, giữ nguyên mật khẩu khi cập nhật', () => {
    assert.deepEqual(check(schemas.createInvitation, { role: ' member ' }), { role: 'member' });
    check(schemas.createInvitation, { role: 'a'.repeat(21) }, 'role');
    check(schemas.createInvitation, { email: {} }, 'email');
    const result = check(schemas.updateAccountAccess, { password: ' x ' }, null, { id: 1 });
    assert.deepEqual(result, { password: ' x ' });
    check(schemas.updateAccountAccess, { role_id: 0 }, 'role_id', { id: 1 });
});

test('AI chỉ nhận lựa chọn đã khai báo, mã sự kiện đúng dạng và kỳ tóm tắt bắt buộc', () => {
    check(schemas.biographyDraft, {}, null, { id: 1 });
    check(schemas.biographyDraft, { language: 'fr' }, 'language', { id: 1 });
    check(schemas.biographyDraft, { purpose: 'post' }, 'purpose', { id: 1 });
    check(schemas.generatePostDraft, { event_id: 'event-1_a', kind: 'general' });
    check(schemas.generatePostDraft, { event_id: 'a/b' }, 'event_id');
    check(schemas.generatePostDraft, { idea: 'a'.repeat(1001) }, 'idea');
    check(schemas.generateFundSummary, { period: 'quarter' });
    check(schemas.generateFundSummary, {}, 'period');
    check(schemas.generateFundSummary, { period: 'year', from: '2023-02-29' }, 'from');
});
