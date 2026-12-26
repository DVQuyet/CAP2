export default function ProfilePassword({ t, passwordForm, updatePasswordField, savingPassword, savePassword }) {
  return (
    <section className="profile-drawer-card">
      <div className="profile-drawer-card-title">
        <span className="material-symbols-outlined">lock_reset</span>
        <div>
          <h3>{t("shared.profile.changePassword")}</h3>
          <p>{t("shared.profile.changePasswordHelp")}</p>
        </div>
      </div>

      <div className="profile-drawer-grid">
        <label className="profile-drawer-full">
          <span>{t("shared.profile.currentPassword")}</span>
          <input
            name="current_password"
            type="password"
            value={passwordForm.current_password}
            onChange={updatePasswordField}
            placeholder={t("shared.profile.currentPassword")}
          />
        </label>

        <label>
          <span>{t("shared.profile.newPassword")}</span>
          <input
            name="new_password"
            type="password"
            value={passwordForm.new_password}
            onChange={updatePasswordField}
            placeholder={t("shared.profile.newPassword")}
          />
        </label>

        <label className="profile-drawer-full">
          <span>{t("shared.profile.confirmPassword")}</span>
          <input
            name="confirm_password"
            type="password"
            value={passwordForm.confirm_password}
            onChange={updatePasswordField}
            placeholder={t("shared.profile.confirmPassword")}
          />
        </label>
      </div>

      <button
        type="button"
        className="profile-drawer-primary"
        onClick={savePassword}
        disabled={savingPassword}
      >
        <span className="material-symbols-outlined">vpn_key</span>
        {savingPassword ? t("shared.profile.changingPassword") : t("shared.profile.changePassword")}
      </button>
    </section>
  );
}
