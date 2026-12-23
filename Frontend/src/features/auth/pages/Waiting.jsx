import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import "./login.css";
import "./waiting.css";

const Waiting = () => {
  const { t } = useTranslation();
  return (
    <div className="login-page" data-no-translate="true">
      <Link to="/" className="back-btn">← {t("navigation.backHome")}</Link>
      <div className="login-box waiting-card">
        <span className="material-symbols-outlined waiting-icon" aria-hidden="true">hourglass_top</span>
        <div className="login-header">
          <h2>{t("auth.waiting.title")}</h2>
          <p>{t("auth.waiting.message")}</p>
        </div>
        <Link to="/login" className="btn-login">{t("auth.waiting.backToLogin")}</Link>
      </div>
    </div>
  );
};

export default Waiting;
