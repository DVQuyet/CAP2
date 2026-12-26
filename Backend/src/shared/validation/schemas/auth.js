// Schema đăng ký, đăng nhập, quên mật khẩu và đăng nhập mạng xã hội.
const { validate, v } = require('../validate');
const { EMAIL_MAX, password, name } = require('./fields');

// ---- Auth ----
const register = validate({
    body: {
        email: v.string({ max: EMAIL_MAX, label: 'email' }),
        password: password(),
        display_name: name('tên hiển thị', 150),
        first_name: name('tên'),
        middle_name: name('tên đệm'),
        surname: name('họ'),
        hometown: name('quê quán', 255),
        birth_date: v.string({ max: 32, label: 'ngày sinh' }),
        clan_id: v.id({ label: 'ID dòng họ', message: 'Vui lòng nhập ID dòng họ hợp lệ' }),
    },
});

const login = validate({
    body: {
        email: v.string({ max: EMAIL_MAX, label: 'email', message: 'Vui lòng nhập email và mật khẩu!' }),
        password: password({ message: 'Vui lòng nhập email và mật khẩu!' }),
    },
});

const forgotPassword = validate({
    body: { email: v.string({ max: EMAIL_MAX, label: 'email', message: 'Email không hợp lệ.' }) },
});

const resetPassword = validate({
    body: {
        email: v.string({ max: EMAIL_MAX, label: 'email' }),
        code: v.string({ max: 20, label: 'mã xác nhận' }),
        new_password: password({ label: 'mật khẩu mới' }),
    },
});

// ---- Đăng nhập mạng xã hội ----
const oauthExchange = validate({
    body: { code: v.string({ required: true, max: 100, label: 'mã đăng nhập', message: 'Mã đăng nhập không hợp lệ hoặc đã hết hạn.' }) },
});

module.exports = {
    register, login, forgotPassword, resetPassword, oauthExchange,
};
