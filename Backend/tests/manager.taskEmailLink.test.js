const test = require('node:test');
const assert = require('node:assert/strict');
const { frontendBaseUrl, DEFAULT_FRONTEND_URL } = require('../src/shared/utils/frontendUrl');

test('địa chỉ gốc giao diện: theo biến môi trường, bỏ dấu / cuối, không có biến thì dùng mặc định', () => {
    assert.equal(frontendBaseUrl({ FRONTEND_URL: 'https://vi-du.test' }), 'https://vi-du.test');
    assert.equal(frontendBaseUrl({ FRONTEND_URL: 'https://vi-du.test//' }), 'https://vi-du.test');
    assert.equal(frontendBaseUrl({ FRONTEND_URL: ' ', INVITE_FRONTEND_URL: 'https://moi.test/', PUBLIC_APP_URL: 'https://khac.test' }), 'https://moi.test');
    assert.equal(frontendBaseUrl({ PUBLIC_APP_URL: 'https://khac.test/' }), 'https://khac.test');
    assert.equal(frontendBaseUrl({}), DEFAULT_FRONTEND_URL);
    assert.doesNotMatch(DEFAULT_FRONTEND_URL, /\/$/);
});

// task.service lấy sendMail từ common.service lúc nạp: thay hàm gửi thư bằng hàm giả rồi mới nạp, không gọi SMTP thật.
function loadWithFakeMailer(sent) {
    const common = require('../src/modules/manager/common.service');
    const original = { sendMail: common.sendMail, isSmtpConfigured: common.isSmtpConfigured };
    common.sendMail = async (mail) => { sent.push(mail); };
    common.isSmtpConfigured = () => true;
    const servicePath = require.resolve('../src/modules/manager/task.service');
    delete require.cache[servicePath];
    const service = require('../src/modules/manager/task.service');
    return { service, restore: () => { Object.assign(common, original); delete require.cache[servicePath]; } };
}

test('thư giao việc chứa đường dẫn đầy đủ tới trang việc của thành viên', async () => {
    const previous = process.env.FRONTEND_URL;
    process.env.FRONTEND_URL = 'https://vi-du.test/';
    const sent = [];
    const { service, restore } = loadWithFakeMailer(sent);
    try {
        const result = await service.sendTaskAssignmentEmail({
            member: { email: 'an@vi-du.test', display_name: 'An <b>' }, title: 'Dọn nhà thờ', dueDate: '2026-12-30', taskId: 42,
        });
        assert.deepEqual(result, { sent: true, skipped: false });
        assert.equal(sent.length, 1);
        const link = 'https://vi-du.test/member/tasks/42';
        assert.ok(sent[0].text.includes(`cập nhật trạng thái: ${link}`));
        assert.ok(sent[0].html.includes(`<a href="${link}">${link}</a>`));
        assert.doesNotMatch(sent[0].text, /: \/member\//);
        assert.doesNotMatch(sent[0].html, /href="\/member\//);
        assert.ok(sent[0].html.includes('An &lt;b&gt;'));
    } finally {
        restore();
        if (previous === undefined) delete process.env.FRONTEND_URL;
        else process.env.FRONTEND_URL = previous;
    }
});
