import { useMemo } from "react";
import { useLanguage } from "../../../../i18n/LanguageContext";
import { posterMap } from "../../model/export/posterMap.js";
import { posterSizeCm } from "../../model/export/posterPlan.js";
import { PRINT_LAYOUT } from "../../model/export/printSheets.js";
import { WideTreeNotice } from "./TreeExportCompactPreview.jsx";

const MAP_WIDTH = 640;
const MAP_HEIGHT = 260;

// Xem trước bản in ghép: mỗi ô là một tờ giấy, số trong ô trùng với số in ở chân tờ.
export default function TreeExportPosterPreview({ form, disabled }) {
  const { t, language } = useLanguage();
  const { layout, scene, foldPrint, update } = form;
  const { poster, palette, nodes, background } = layout;
  const map = useMemo(() => (poster.tooMany || !nodes.length ? null : posterMap({ poster, nodes, width: MAP_WIDTH, height: MAP_HEIGHT })), [nodes, poster]);
  if (!scene.nodes.length) return <p className="fte-exportPreview fte-exportError" role="status">{t("tree.export.emptyScope")}</p>;

  const count = poster.sheets.length;
  const size = posterSizeCm(poster);
  const wide = <WideTreeNotice width={size.width} print={foldPrint} onUse={() => update({ layout: PRINT_LAYOUT.FOLD })} disabled={disabled} />;
  if (!map) return <div className="fte-exportPreview"><p className="fte-exportError" role="alert">{t("tree.export.poster.tooMany", { count })}</p>{wide}</div>;
  const paper = `${t(`tree.export.papers.${poster.paper}`)} ${t(`tree.export.orientations.${poster.orientation}`).toLocaleLowerCase()}`;
  return (
    <section className="fte-exportPreview" aria-label={t("tree.export.preview")}>
      <svg className="fte-exportPosterMap" viewBox={`-1 -1 ${map.width + 2} ${map.height + 2}`} role="img" aria-label={t("tree.export.poster.map", { count })}>
        {map.cells.map((cell) => <rect key={cell.number} x={cell.x} y={cell.y} width={cell.width} height={cell.height} fill={background} stroke={palette.accent} />)}
        <path d={map.cards} fill={palette.gold} fillOpacity="0.55" />
        {map.cells.map((cell) => (
          <text key={cell.number} x={cell.x + cell.width / 2} y={cell.y + cell.height / 2} fontSize={cell.fontSize} fontWeight="800" textAnchor="middle" dominantBaseline="central" fill={palette.accent}>{cell.number}</text>
        ))}
      </svg>
      <strong>{t("tree.export.poster.summary", { count, paper })}</strong>
      <small className="fte-exportHint">
        {t("tree.export.poster.size", { ...size, value: poster.namePt.toLocaleString(language) })}
        {poster.crossed ? ` ${t("tree.export.poster.crossed", { count: poster.crossed })}` : ""}
      </small>
      {wide}
    </section>
  );
}
