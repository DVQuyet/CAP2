// Schema lời mời, phân quyền, dòng họ, tài khoản do quản trị tạo và lưu trữ thành viên.
const { validate, v } = require('../validate');
const { EMAIL_MAX, TEXT_BYTES, password, name, nullableId } = require('./fields');

// ---- Lời mời / phân quyền ----
const createInvitation = validate({
    body: {
        email: v.string({ max: EMAIL_MAX, label: 'email', message: 'Email không hợp lệ.' }),
        role: v.string({ max: 20, label: 'vai trò' }),
    },
});
const updateAccountAccess = validate({
    params: { id: v.id({ label: 'account_id', message: 'account_id không hợp lệ' }) },
    body: {
        email: v.string({ max: EMAIL_MAX, label: 'email' }),
        password: password({ trim: false }),
        role_id: v.id({ label: 'vai trò' }),
    },
});

// ---- Dòng họ ----
const updateClanInfo = validate({
    body: {
        clan_name: v.string({ required: true, max: 200, label: 'tên dòng họ', message: 'Tên dòng họ không được để trống' }),
        history: v.string({ max: 50000, maxBytes: TEXT_BYTES, label: 'lịch sử' }), clan_id: v.id({ label: 'dòng họ' }),
        hall_address: v.string({ max: 500, label: 'địa chỉ nhà thờ họ' }),
    },
});
const registerClan = validate({
    body: {
        clan_name: v.string({ required: true, max: 200, label: 'tên dòng họ', message: 'Thiếu tên dòng họ (clan_name)' }),
        chief_account_id: v.id({ required: true, label: 'chief_account_id', message: 'Thiếu id trưởng họ (chief_account_id) hoặc không hợp lệ' }),
    },
});
const registerClanWithManager = validate({
    body: {
        clan_name: v.string({ required: true, max: 200, label: 'tên dòng họ', message: 'Thiếu tên dòng họ' }),
        email: v.string({ required: true, max: EMAIL_MAX, label: 'email', message: 'Thiếu email' }),
        password: password({ required: true, message: 'Thiếu mật khẩu' }),
        display_name: v.string({ required: true, max: 150, label: 'tên hiển thị', message: 'Thiếu tên hiển thị' }),
        first_name: name('tên'),
        middle_name: name('tên đệm'),
        surname: name('họ'),
        birth_date: v.string({ max: 32, label: 'ngày sinh' }),
        gender: v.string({ max: 20, label: 'giới tính' }),
        hometown: name('quê quán', 255),
    },
});

// ---- Tài khoản (admin, trừ đổi vai trò) ----
const adminCreateAccount = validate({
    body: {
        email: v.string({ max: EMAIL_MAX, label: 'email' }),
        password: password(),
        role_id: v.int({ min: 0, label: 'vai trò' }),
        status: v.string({ max: 20, label: 'trạng thái' }),
        display_name: name('tên hiển thị', 150),
        first_name: name('tên'),
        middle_name: name('tên đệm'),
        surname: name('họ'),
        clan_id: nullableId('ID dòng họ'),
    },
});
const adminCreateManager = validate({
    body: {
        email: v.string({ max: EMAIL_MAX, label: 'email' }),
        password: password(),
        surname: name('họ'),
        middle_name: name('tên đệm'),
        first_name: name('tên'),
        gender: v.string({ max: 20, label: 'giới tính' }),
        birth_date: v.string({ max: 32, label: 'ngày sinh' }),
        hometown: name('quê quán', 255),
        generation: v.int({ min: 0, max: 1000, label: 'đời' }),
        clan_id: v.id({ required: true, label: 'clan_id', message: 'Cần clan_id (dòng họ) hợp lệ' }),
    },
});
const adminDeleteAccount = validate({
    params: { id: v.id({ label: 'account_id', message: 'account_id không hợp lệ' }) },
});

// ---- Lưu trữ thành viên ----
const archiveMember = validate({
    params: { id: v.id({ label: 'account_id', message: 'account_id không hợp lệ' }) },
    body: { reason: v.string({ max: 1000, label: 'lý do' }) },
});
const restoreArchivedMember = validate({
    params: { id: v.id({ label: 'archive_id', message: 'archive_id không hợp lệ' }) },
});

module.exports = {
    createInvitation, updateAccountAccess, updateClanInfo, registerClan, registerClanWithManager, adminCreateAccount, adminCreateManager, adminDeleteAccount, archiveMember, restoreArchivedMember,
};
