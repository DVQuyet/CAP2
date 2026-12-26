import { useTranslation } from "react-i18next";
import useNumber from "./useNumber.js";
import { percent } from "../model/statsView.js";

function Tile({ label, value, note, main = false }) {
  return (
    <div className={`cst-tile${main ? " is-main" : ""}`}>
      <dt>{label}</dt>
      <dd>
        <span className="cst-tileValue">{value}</span>
        {note ? <span className="cst-tileNote">{note}</span> : null}
      </dd>
    </div>
  );
}

// Các con số tổng quan; tuổi thọ trung bình luôn ghi rõ tính trên bao nhiêu người.
export default function SummaryTiles({ summary, lifespan }) {
  const { t } = useTranslation();
  const format = useNumber();
  const share = (count) => t("clanStats.tiles.share", { percent: percent(count, summary.total) });
  const withUnknown = (count, unknown) => (unknown > 0 ? `${share(count)} · ${t("clanStats.tiles.unknown", { n: format(unknown) })}` : share(count));
  return (
    <dl className="cst-tiles">
      <Tile main label={t("clanStats.tiles.total")} value={format(summary.total)} />
      <Tile label={t("clanStats.tiles.generations")} value={format(summary.generations)} />
      <Tile label={t("clanStats.tiles.branches")} value={format(summary.branches)} note={summary.branches ? null : t("clanStats.tiles.noBranch")} />
      <Tile label={t("clanStats.tiles.living")} value={format(summary.living)} note={share(summary.living)} />
      <Tile label={t("clanStats.tiles.deceased")} value={format(summary.deceased)} note={withUnknown(summary.deceased, summary.unknown_status)} />
      <Tile label={t("clanStats.tiles.male")} value={format(summary.male)} note={share(summary.male)} />
      <Tile label={t("clanStats.tiles.female")} value={format(summary.female)} note={withUnknown(summary.female, summary.unknown_gender)} />
      <Tile
        label={t("clanStats.tiles.lifespan")}
        value={lifespan.counted ? t("clanStats.tiles.years", { years: format(lifespan.average) }) : "—"}
        note={lifespan.counted
          ? t("clanStats.tiles.lifespanBasis", { counted: format(lifespan.counted), deceased: format(lifespan.deceased) })
          : t("clanStats.tiles.noLifespan")}
      />
    </dl>
  );
}
