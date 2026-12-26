import { useTranslation } from "react-i18next";
import { largest, pyramidRows } from "../model/statsView.js";
import useNumber from "./useNumber.js";
import ChartCard, { GenderLegend, Tip } from "./ChartCard";

// Tháp tuổi người còn sống: nam bên trái, nữ bên phải. Người thiếu ngày sinh hoặc giới tính ghi thành lời, không đoán.
export default function AgePyramid({ pyramid }) {
  const { t } = useTranslation();
  const format = useNumber();
  const rows = pyramidRows(pyramid.groups).map((row) => ({ ...row, total: row.male + row.female + row.unknown_gender }));
  const nameOf = (row) => (row.to === null ? t("clanStats.ages.oldest", { from: row.from }) : t("clanStats.ages.range", { from: row.from, to: row.to }));
  const top = largest(rows, "total");
  const unknownGender = rows.reduce((sum, row) => sum + row.unknown_gender, 0);
  const table = {
    head: ["age", "male", "female", "unknownGender"].map((key) => t(`clanStats.columns.${key}`)),
    rows: rows.map((row) => [nameOf(row), row.male, row.female, row.unknown_gender]),
  };
  return (
    <ChartCard title={t("clanStats.ages.title")} hint={t("clanStats.ages.hint", { n: format(pyramid.living) })} table={table}>
      {rows.length ? (
        <>
          <GenderLegend />
          <div className="cst-pyramid" role="img" aria-label={t("clanStats.ages.aria", { name: top ? nameOf(top) : "", count: format(top?.total || 0) })}>
            {rows.map((row) => (
              <div className="cst-pyramidRow" key={row.from}>
                <span className="cst-side is-left">
                  <b>{row.male ? format(row.male) : ""}</b>
                  <i className="is-male" style={{ width: `${row.maleSize}%` }} />
                </span>
                <span className="cst-age">{nameOf(row)}</span>
                <span className="cst-side">
                  <i className="is-female" style={{ width: `${row.femaleSize}%` }} />
                  <b>{row.female ? format(row.female) : ""}</b>
                </span>
                <Tip
                  title={t("clanStats.ages.tip", { range: nameOf(row) })}
                  items={["male", "female", "unknown_gender"]
                    .filter((key) => key !== "unknown_gender" || row[key] > 0)
                    .map((key) => ({ key, label: t(`clanStats.gender.${key}`), value: row[key] }))}
                />
              </div>
            ))}
          </div>
        </>
      ) : <p className="cst-none">{t("clanStats.ages.none")}</p>}
      {pyramid.unknown_age > 0 ? <p className="cst-note">{t("clanStats.ages.unknownAge", { n: format(pyramid.unknown_age) })}</p> : null}
      {unknownGender > 0 ? <p className="cst-note">{t("clanStats.ages.unknownGender", { n: format(unknownGender) })}</p> : null}
    </ChartCard>
  );
}
