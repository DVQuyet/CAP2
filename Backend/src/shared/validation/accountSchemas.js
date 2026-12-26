// Schema các route ghi của thanh toán, gói cước, nhận lời mời và khu thành viên (tách khỏi schemas.js).
// Chỉ chặn sai kiểu và quá cỡ; controller giữ kiểm tra nghiệp vụ và thông báo cũ.
const { validate, v } = require('./validate');

const text = (label, max = 255) => v.string({ max, label });
const nullableId = (label) => v.int({ min: 0, label });
const secret = (label) => v.string({ trim: false, codePoints: true, max: 128, label });
const idParam = (label) => ({ id: v.id({ required: true, label, message: `${label} không hợp lệ` }) });

// ---- Thanh toán, gói cước ----
const purchase = {
    plan_code: text('mã gói', 50),
    planCode: text('mã gói', 50),
    period_quantity: v.number({ label: 'số kỳ' }),
};
const createSepayPayment = validate({ body: { clan_id: nullableId('dòng họ'), ...purchase } });
// Webhook SePay: chỉ kiểm các trường chữ dùng để khớp đơn; số tiền và trường khác giữ nguyên để không chặn nhầm giao dịch thật.
const sepayWebhook = validate({
    body: Object.fromEntries(['content', 'description', 'transferContent', 'transaction_content', 'reference', 'referenceCode']
        .map((field) => [field, text('nội dung chuyển khoản', 10000)])),
});
const cancelPayment = validate({ params: { paymentId: v.id({ required: true, label: 'ID giao dịch' }) } });
const manualUpgradeClan = validate({
    params: { clanId: v.id({ required: true, label: 'clanId', message: 'clanId không hợp lệ.' }) },
    body: purchase,
});
const planFields = {
    code: text('mã gói', 50),
    name: text('tên gói', 100),
    description: text('mô tả', 10000),
    price_vnd: v.number({ min: 0, max: 2147483647, label: 'giá gói', message: 'Giá gói không hợp lệ.' }),
    billing_cycle: text('chu kỳ gói', 20),
    person_limit: v.int({ min: 0, max: 2147483647, label: 'giới hạn hồ sơ', message: 'Giới hạn hồ sơ không hợp lệ.' }),
    account_limit: v.int({ min: 0, max: 2147483647, label: 'giới hạn tài khoản', message: 'Giới hạn tài khoản không hợp lệ.' }),
    is_active: v.boolean({ label: 'đang bán' }),
};
const createPlan = validate({ body: planFields });
const updatePlan = validate({
    params: { planId: v.id({ required: true, label: 'planId', message: 'planId không hợp lệ.' }) },
    body: planFields,
});

// ---- Nhận lời mời ----
const acceptInvitation = validate({
    body: { token: text('mã lời mời'), password: secret('mật khẩu'), confirm_password: secret('mật khẩu xác nhận') },
});

// ---- Khu thành viên ----
const memberItemId = validate({ params: idParam('ID') });
const changeMemberPassword = validate({
    body: { current_password: secret('mật khẩu hiện tại'), new_password: secret('mật khẩu mới') },
});
const verifyTreeEditSession = validate({
    body: { key: text('khóa sửa tạm'), activate: v.boolean({ label: 'activate' }) },
});
const memberChat = validate({ body: { message: text('tin nhắn', 5000) } });
const createMemberReminder = validate({
    body: { title: text('tiêu đề'), date: text('ngày', 40), note: text('ghi chú', 10000) },
});
const proposeProfile = validate({
    body: {
        bio: text('tiểu sử', 20000),
        avatar_url: text('ảnh đại diện', 65535),
        avatar_media_id: nullableId('ảnh đại diện'),
    },
});

module.exports = {
    createSepayPayment, sepayWebhook, cancelPayment, manualUpgradeClan, createPlan, updatePlan, acceptInvitation,
    memberItemId, changeMemberPassword, verifyTreeEditSession, memberChat, createMemberReminder, proposeProfile,
};
