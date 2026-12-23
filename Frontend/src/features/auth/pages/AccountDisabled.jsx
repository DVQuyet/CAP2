import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import "./login.css";
import "./waiting.css";

export default function AccountDisabled() {
  const { t } = useTranslation();
  const location = useLocation();

  return (
    <div className="login-page" data-no-translate="true">
      <Link to="/" className="back-btn">← {t("navigation.backHome")}</Link>
      <div className="login-box waiting-card">
        <span className="material-symbols-outlined waiting-icon" aria-hidden="true">block</span>
        <div className="login-header">
          <h2>{t("auth.disabled.title")}</h2>
          <p>{location.state?.message || t("auth.disabled.message")}</p>
        </div>
        <Link to="/login" className="btn-login">{t("auth.disabled.backToLogin")}</Link>
      </div>
    </div>
  );
}
