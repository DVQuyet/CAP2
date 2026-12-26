import { useTranslation } from "react-i18next";
import { largest, monthRows } from "../model/statsView.js";
import useNumber from "./useNumber.js";
import ChartCard, { Tip } from "./ChartCard";

// kind: "birth" (sinh nhật, dương lịch) hoặc "death" (ngày giỗ, âm lịch). Mười hai cột, số ghi trên đầu cột.
export default function MonthChart({ kind, counts }) {
  const { t } = useTranslation();
  const format = useNumber();
  const rows = monthRows(counts);
  const nameOf = (row) => t("clanStats.months.name", { n: row.month });
  const top = largest(rows, "count");
  const table = { head: [t("clanStats.columns.month"), t("clanStats.columns.people")], rows: rows.map((row) => [nameOf(row), row.count]) };
  return (
    <ChartCard title={t(`clanStats.months.${kind}Title`)} hint={t(`clanStats.months.${kind}Hint`)} table={top ? table : null}>
      {top ? (
        <div className="cst-months" role="img" aria-label={t("clanStats.months.aria", { name: nameOf(top), count: format(top.count) })}>
          {rows.map((row) => (
            <div className="cst-month" key={row.month}>
              <span className="cst-column">
                <b>{row.count ? format(row.count) : ""}</b>
                <i className="is-single" style={{ height: `${row.size}%` }} />
              </span>
              <span className="cst-monthName">{row.month}</span>
              <Tip title={nameOf(row)} items={[{ label: t("clanStats.months.people"), value: row.count }]} />
            </div>
          ))}
        </div>
      ) : <p className="cst-none">{t(`clanStats.months.${kind}None`)}</p>}
    </ChartCard>
  );
}
