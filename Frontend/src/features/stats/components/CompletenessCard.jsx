import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { clanTreePath, completenessRows, missingListPath } from "../model/statsView.js";
import useNumber from "./useNumber.js";
import ChartCard from "./ChartCard";

// Hồ sơ đã điền tới đâu. treePath chỉ được truyền khi người xem có quyền sửa cây; listPath là cây để xem ai còn thiếu.
export default function CompletenessCard({ completeness, treePath, listPath, clanId }) {
  const { t } = useTranslation();
  const format = useNumber();
  return (
    <ChartCard title={t("clanStats.completeness.title")} hint={t("clanStats.completeness.hint")}>
      <ul className="cst-meters">
        {completenessRows(completeness).map((row) => (
          <li key={row.key}>
            <span className="cst-meterHead">
              <span>{t(`clanStats.completeness.${row.key}`)}</span>
              <span><b>{row.percent}%</b> <small>{t("clanStats.completeness.count", { have: format(row.have), total: format(row.total) })}</small></span>
            </span>
            <span className="cst-meter" aria-hidden="true"><i style={{ width: `${row.percent}%` }} /></span>
            {row.total > row.have ? (
              <Link className="cst-missing" to={missingListPath(listPath, row.key, clanId)}>
                {t("clanStats.completeness.missing", { n: format(row.total - row.have), what: t(`clanStats.completeness.lacks.${row.key}`) })}
                <span className="material-symbols-outlined" aria-hidden="true">chevron_right</span>
              </Link>
            ) : null}
          </li>
        ))}
      </ul>
      {treePath ? (
        <Link className="ui-btn ui-btn--secondary cst-fill" to={clanTreePath(treePath, clanId)}>
          <span className="material-symbols-outlined" aria-hidden="true">edit</span>
          {t("clanStats.completeness.fill")}
        </Link>
      ) : null}
    </ChartCard>
  );
}
