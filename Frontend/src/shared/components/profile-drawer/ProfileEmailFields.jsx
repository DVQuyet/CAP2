import { isEmailChange } from "../../utils/profileEmailChange.js";

// Ô email đăng nhập. Sửa thành email khác thì hiện thêm ô mật khẩu hiện tại: máy chủ không đổi email nếu thiếu.
export default function ProfileEmailFields({ t, basicForm, savedEmail, updateBasicField }) {
  return (
    <>
      <label>
        <span>{t("auth.login.emailPlaceholder")}</span>
        <input
          name="email"
          type="email"
          value={basicForm.email}
          onChange={updateBasicField}
          placeholder="email@example.com"
        />
      </label>

      {isEmailChange(savedEmail, basicForm.email) && (
        <label className="profile-drawer-full">
          <span>{t("shared.profile.emailChange.passwordLabel")}</span>
          <input
            name="current_password"
            type="password"
            autoComplete="current-password"
            value={basicForm.current_password || ""}
            onChange={updateBasicField}
            placeholder={t("shared.profile.currentPassword")}
          />
        </label>
      )}
    </>
  );
}
