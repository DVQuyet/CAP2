import { useTranslation } from "react-i18next";
import { generationRows, largest } from "../model/statsView.js";
import useNumber from "./useNumber.js";
import ChartCard, { GenderLegend, Tip } from "./ChartCard";

// Mỗi đời một thanh ngang chia nam / nữ; số ở đầu thanh là tổng, số còn sống ghi dưới tên đời.
export default function GenerationChart({ generations }) {
  const { t } = useTranslation();
  const format = useNumber();
  const rows = generationRows(generations);
  const nameOf = (row) => (row.generation === null ? t("clanStats.generations.unknown") : t("clanStats.generations.name", { n: row.generation }));
  const top = largest(rows, "total");
  const withUnknown = rows.some((row) => row.unknown_gender > 0);
  const table = {
    head: ["generation", "total", "male", "female", "unknownGender", "living"].map((key) => t(`clanStats.columns.${key}`)),
    rows: rows.map((row) => [nameOf(row), row.total, row.male, row.female, row.unknown_gender, row.living]),
  };
  return (
    <ChartCard title={t("clanStats.generations.title")} hint={t("clanStats.generations.hint")} table={table}>
      <GenderLegend withUnknown={withUnknown} />
      <div className="cst-bars" role="img" aria-label={t("clanStats.generations.aria", { n: rows.length, name: top ? nameOf(top) : "", count: format(top?.total || 0) })}>
        {rows.map((row) => (
          <div className="cst-row" key={row.generation ?? "none"}>
            <span className="cst-rowName">
              {nameOf(row)}
              <small>{t("clanStats.generations.living", { n: format(row.living) })}</small>
            </span>
            <span className="cst-track">
              <span className="cst-stack" style={{ width: `${row.size}%` }}>
                {row.parts.map((part) => <i key={part.key} className={`is-${part.key}`} style={{ flexGrow: part.value }} />)}
              </span>
              <b>{format(row.total)}</b>
            </span>
            <Tip
              title={nameOf(row)}
              items={[
                ...row.parts.map((part) => ({ key: part.key, label: t(`clanStats.gender.${part.key}`), value: part.value })),
                { label: t("clanStats.columns.living"), value: row.living },
              ]}
            />
          </div>
        ))}
      </div>
    </ChartCard>
  );
}
