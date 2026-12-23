import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";

export default function NotFound() {
  const { t } = useTranslation();

  return (
    <div className="not-found-container">
      <h1>{t("public.notFound.title")}</h1>
      <p>{t("public.notFound.desc")}</p>
      <Link to="/" className="btn-primary">
        {t("public.notFound.backHome")}
      </Link>
    </div>
  );
}
