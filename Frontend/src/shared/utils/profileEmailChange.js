// Đổi email đăng nhập trong ngăn hồ sơ (hàm thuần). Máy chủ chỉ nhận email mới khi kèm đúng mật khẩu hiện tại,
// nên form chỉ hỏi và chỉ gửi mật khẩu khi email khác email đang dùng.
const normalize = (value) => String(value || "").trim().toLowerCase();

export function isEmailChange(savedEmail, formEmail) {
  const next = normalize(formEmail);
  return Boolean(next) && next !== normalize(savedEmail);
}

export function profileUpdateBody(form, generation, changingEmail) {
  const { display_name, email, surname, middle_name, first_name, hometown } = form;
  return {
    display_name, email, surname, middle_name, first_name, hometown, generation,
    ...(changingEmail && { current_password: form.current_password || "" }),
  };
}

const ERROR_KEYS = {
  CURRENT_PASSWORD_REQUIRED: "shared.profile.emailChange.passwordRequired",
  CURRENT_PASSWORD_INCORRECT: "shared.profile.emailChange.passwordIncorrect",
  EMAIL_INVALID: "shared.profile.emailChange.emailInvalid",
};

// Câu lỗi theo ngôn ngữ giao diện cho các mã lỗi đổi email; mã khác trả "" để nơi gọi dùng câu chung.
export function emailChangeErrorMessage(error, t) {
  const key = ERROR_KEYS[error?.code || error?.data?.code];
  return key ? t(key) : "";
}
