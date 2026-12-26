import { useCallback, useState } from "react";
import { apiRequest } from "../../../services/api";
import { persistAuthSession } from "../../utils/auth";
import { ensureMediaToken } from "../../../services/mediaToken";
import { friendlyErrorMessage } from "../../utils/friendlyError";
import { passwordPolicyMessage } from "../../utils/passwordPolicy";

const EMPTY_PASSWORD_FORM = { current_password: "", new_password: "", confirm_password: "" };

export default function useProfilePassword(profile, currentUser, setMessage, t) {
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordForm, setPasswordForm] = useState(EMPTY_PASSWORD_FORM);
  const resetPasswordForm = useCallback(() => setPasswordForm(EMPTY_PASSWORD_FORM), []);

  const updatePasswordField = useCallback((event) => {
    const { name, value } = event.target;
    setPasswordForm((prev) => ({ ...prev, [name]: value }));
  }, []);

  const savePassword = useCallback(async () => {
    setMessage("");

    if (!passwordForm.current_password || !passwordForm.new_password) { setMessage(t("shared.profile.passwordRequired")); return; }
    if (passwordForm.new_password !== passwordForm.confirm_password) { setMessage(t("auth.forgotPassword.passwordMismatch")); return; }
    const weakPassword = passwordPolicyMessage(t, passwordForm.new_password, { email: profile?.email || currentUser?.email });
    if (weakPassword) { setMessage(weakPassword); return; }

    setSavingPassword(true);

    try {
      const result = await apiRequest("/api/member/password", {
        method: "PUT",
        body: JSON.stringify({
          current_password: passwordForm.current_password,
          new_password: passwordForm.new_password,
        }),
      });

      // Backend thu hồi token cũ khi đổi mật khẩu và trả token mới.
      if (result?.token) {
        persistAuthSession({ token: result.token });
        await ensureMediaToken();
      }

      setPasswordForm(EMPTY_PASSWORD_FORM);

      setMessage(t("shared.profile.passwordChanged"));
    } catch (error) {
      setMessage(friendlyErrorMessage(error, t));
    } finally {
      setSavingPassword(false);
    }
  }, [passwordForm, profile?.email, currentUser?.email, setMessage, t]);

  return { passwordForm, savingPassword, updatePasswordField, savePassword, resetPasswordForm };
}
