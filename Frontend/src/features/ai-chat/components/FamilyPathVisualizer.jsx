import { useTranslation } from "react-i18next";

export default function FamilyPathVisualizer({ pathVisualizer }) {
  const { t } = useTranslation();
  const crumbs = pathVisualizer?.breadcrumb || [];
  if (!crumbs.length) return null;

  return (
    <ol className="ai-path-visualizer" aria-label={t("aiChat.pathLabel")}>
      {crumbs.map((crumb, index) => (
        <li key={`${crumb}-${index}`} className={`ai-path-node${index === 0 || index === crumbs.length - 1 ? " is-end" : ""}`}>
          <span className="ai-path-name">{crumb}</span>
          {index < crumbs.length - 1 ? (
            <span className="material-symbols-outlined ai-path-arrow" aria-hidden="true">arrow_forward</span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
