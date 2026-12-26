const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const { verifyInvitation, acceptInvitation } = require('../src/modules/invitations/invitation.controller');
const { getGeneralPosts, getPostComments } = require('../src/modules/member/memberPostInteraction.controller');
const { exportBookPdfMember } = require('../src/modules/genealogy/bookPdf.controller');

const token = 'x'.repeat(40);
const password = 'Matkhau4789!';

for (const [name, handler, req] of [
    ['xác minh', verifyInvitation, { query: { token } }],
    ['nhận', acceptInvitation, { body: { token, password, confirm_password: password } }],
]) {
    test(`INVITATION_INVALID khi ${name} lời mời không tồn tại`, async () => {
        createMockDb(() => [[]]);
        const res = mockRes();
        await handler(req, res);
        assert.equal(res.statusCode, 404);
        assert.deepEqual(res.body, { success: false, code: 'INVITATION_INVALID', message: 'Lời mời không hợp lệ.' });
    });
}

for (const [name, handler, status, message] of [
    ['xem bài viết', getGeneralPosts, 400, 'Tài khoản chưa thuộc dòng họ nào.'],
    ['xem bình luận', getPostComments, 400, 'Tài khoản chưa thuộc dòng họ nào.'],
    ['xuất sổ gia phả', exportBookPdfMember, 403, 'Tài khoản chưa thuộc dòng họ nào'],
]) {
    test(`NO_CLAN khi thành viên chưa có dòng họ ${name}`, async () => {
        createMockDb(() => [[{ clan_id: null }]]);
        const res = mockRes();
        await handler({ user: { id: 5, role_id: 3 }, params: { id: 1 } }, res);
        assert.equal(res.statusCode, status);
        assert.deepEqual(res.body, { success: false, code: 'NO_CLAN', message });
    });
}
