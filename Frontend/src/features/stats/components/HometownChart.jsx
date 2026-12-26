import { useTranslation } from "react-i18next";
import { hometownRows, percent } from "../model/statsView.js";
import useNumber from "./useNumber.js";
import ChartCard, { Tip } from "./ChartCard";

function HometownBar({ name, note, count, size, total, muted = false }) {
  const { t } = useTranslation();
  const format = useNumber();
  return (
    <div className="cst-row is-wide">
      <span className="cst-rowName">{name}{note ? <small>{note}</small> : null}</span>
      <span className="cst-track">
        <span className="cst-stack" style={{ width: `${size}%` }}><i className={muted ? "is-unknown_gender" : "is-single"} /></span>
        <b>{format(count)}</b>
      </span>
      <Tip title={name} items={[{ label: t("clanStats.hometowns.share", { percent: percent(count, total) }), value: count }]} />
    </div>
  );
}

// Quê quán theo tên tỉnh đã ghi trong hồ sơ; tỉnh đã sáp nhập có ghi chú đơn vị hiện nay.
export default function HometownChart({ hometowns, total }) {
  const { t } = useTranslation();
  const format = useNumber();
  const { all, top, rest, other } = hometownRows(hometowns);
  const noteOf = (row) => (row.nowIn ? t(row.renamed ? "clanStats.hometowns.renamed" : "clanStats.hometowns.nowIn", { unit: row.nowIn }) : null);
  const otherName = t("clanStats.hometowns.other");
  const table = {
    head: ["province", "nowIn", "people"].map((key) => t(`clanStats.columns.${key}`)),
    rows: [...all.map((row) => [row.name, row.nowIn || row.name, row.count]), ...(other.count ? [[otherName, "—", other.count]] : [])],
  };
  return (
    <ChartCard title={t("clanStats.hometowns.title")} hint={t("clanStats.hometowns.hint")} table={table}>
      <div
        className="cst-bars"
        role="img"
        aria-label={all.length ? t("clanStats.hometowns.aria", { n: all.length, name: all[0].name, count: format(all[0].count) }) : t("clanStats.hometowns.none")}
      >
        {top.map((row) => <HometownBar key={row.name} name={row.name} note={noteOf(row)} count={row.count} size={row.size} total={total} />)}
        {rest ? <HometownBar name={t("clanStats.hometowns.rest", { n: rest.provinces })} count={rest.count} size={rest.size} total={total} /> : null}
        {other.count ? <HometownBar muted name={otherName} count={other.count} size={other.size} total={total} /> : null}
      </div>
      {other.count ? <p className="cst-note">{t("clanStats.hometowns.otherNote", { missing: format(other.missing), unrecognized: format(other.unrecognized) })}</p> : null}
    </ChartCard>
  );
}
