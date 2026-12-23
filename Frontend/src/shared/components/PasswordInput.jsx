import { useState } from "react";
import { useTranslation } from "react-i18next";
import "./PasswordInput.css";

export default function PasswordInput(props) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const label = visible ? t("auth.hidePassword") : t("auth.showPassword");

  return (
    <div className="password-field">
      <input {...props} type={visible ? "text" : "password"} />
      <button type="button" className="password-field-toggle" aria-label={label} title={label} onClick={() => setVisible((value) => !value)}>
        <span className="material-symbols-outlined" aria-hidden="true">{visible ? "visibility_off" : "visibility"}</span>
      </button>
    </div>
  );
}
