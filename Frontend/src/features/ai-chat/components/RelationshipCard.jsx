import { useTranslation } from "react-i18next";
import FamilyPathVisualizer from "./FamilyPathVisualizer";

// Thẻ trả lời quan hệ kiểu trang sổ: nhãn nhỏ, tên quan hệ chữ serif, gạch vàng mảnh, rồi đường quan hệ.
export default function RelationshipCard({ message }) {
  const { t } = useTranslation();
  const metadata = message?.metadata || message || {};
  const label = metadata.relationshipLabel || metadata.relationshipKey;
  const source = metadata.sourcePerson?.name;
  const target = metadata.targetPerson?.name;

  const crumbs = metadata.pathVisualizer?.breadcrumb;
  if (Array.isArray(metadata.relationshipPath) && !metadata.relationshipPath.length) return null;
  if (!Array.isArray(crumbs) || crumbs.length < 2) return null;

  return (
    <section className="ai-relationship-card" aria-label={t("aiChat.relationEyebrow")}>
      {label ? (
        <header className="ai-relationship-head">
          <span className="ai-relationship-eyebrow">{t("aiChat.relationEyebrow")}</span>
          <strong className="ai-relationship-title">{label}</strong>
          {source && target ? <small className="ai-relationship-sub">{t("aiChat.relationOf", { target, source })}</small> : null}
        </header>
      ) : null}
      <FamilyPathVisualizer crumbs={crumbs} />
    </section>
  );
}
