import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { completenessRows } from "../model/statsView.js";
import useNumber from "./useNumber.js";
import ChartCard from "./ChartCard";

// Hồ sơ đã điền tới đâu. treePath chỉ được truyền khi người xem có quyền sửa cây.
export default function CompletenessCard({ completeness, treePath }) {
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
          </li>
        ))}
      </ul>
      {treePath ? (
        <Link className="ui-btn ui-btn--secondary cst-fill" to={treePath}>
          <span className="material-symbols-outlined" aria-hidden="true">edit</span>
          {t("clanStats.completeness.fill")}
        </Link>
      ) : null}
    </ChartCard>
  );
}
