import { useMemo } from "react";
import { useLanguage } from "../../../../i18n/LanguageContext";
import { printMap } from "../../model/export/printMap.js";

const MAP_WIDTH = 640;
const MAP_HEIGHT = 260;

function PagesMap({ print, options }) {
  const { t } = useLanguage();
  const { palette } = print;
  const map = useMemo(() => printMap(print, MAP_WIDTH, MAP_HEIGHT), [print]);
  const paper = options.includeBackground ? palette.canvas : palette.surface;
  return (
    <svg className="fte-exportPosterMap" viewBox={`-1 -1 ${map.width + 2} ${map.height + 2}`} role="img" aria-label={t("tree.export.compact.map", { count: print.count })}>
      {map.cells.map((cell) => <rect key={cell.number} x={cell.x} y={cell.y} width={cell.width} height={cell.height} fill={paper} stroke={palette.accent} />)}
      <path d={map.panels} fill={palette.surface} stroke={palette.border} strokeWidth="0.6" />
      <path d={map.marks} fill={palette.gold} fillOpacity={print.list ? 0.6 : 0.8} />
      {print.count > 1 ? map.cells.map((cell) => (
        <text key={cell.number} x={cell.x + cell.width - 4} y={cell.y + cell.height - 4} fontSize={cell.fontSize * 0.7} fontWeight="800" textAnchor="end" fill={palette.accent}>{cell.number}</text>
      )) : null}
    </svg>
  );
}

function summaryText({ print, options, t, language }) {
  const { list, plan, count } = print;
  const orientation = plan.page.widthMm > plan.page.heightMm ? "wide" : "tall";
  const paper = `${t(`tree.export.papers.${options.paper}`)} ${t(`tree.export.orientations.${orientation}`).toLocaleLowerCase()}`;
  const value = plan.namePt.toLocaleString(language);
  if (list) return { title: t("tree.export.compact.summaryList", { count, paper }), size: t("tree.export.compact.sizeList", { value, columns: plan.columns }) };
  if (count === 1) return { title: t("tree.export.compact.summaryFoldOne", { paper }), size: t("tree.export.compact.sizeFoldOne", { value }) };
  return {
    title: t("tree.export.compact.summaryFold", { count, paper }),
    size: t("tree.export.compact.sizeFold", { width: plan.grid.widthCm, height: plan.grid.heightCm, blocks: plan.blocks.length, value }),
  };
}

// Xem trước hai bố cục in gọn: từng tờ thu nhỏ, số tờ và cỡ chữ in ra.
export default function TreeExportCompactPreview({ form }) {
  const { t, language } = useLanguage();
  const { print, options, scene } = form;
  if (!scene.people.length) return <p className="fte-exportPreview fte-exportError" role="status">{t("tree.export.emptyScope")}</p>;
  if (!print) return <p className="fte-exportPreview fte-exportHint fte-exportPending" role="status">{t("tree.export.compact.loading")}</p>;
  if (print.tooMany) return <p className="fte-exportError fte-exportPreview" role="alert">{t("tree.export.compact.tooMany", { count: print.count })}</p>;
  const { title, size } = summaryText({ print, options, t, language });
  const small = !print.list && print.plan.namePt < options.namePt;
  return (
    <section className="fte-exportPreview" aria-label={t("tree.export.preview")}>
      <PagesMap print={print} options={options} />
      <strong>{title}</strong>
      <small className="fte-exportHint">{size}</small>
      {small ? <small className="fte-exportHint" role="status">{t("tree.export.compact.smaller", { value: print.plan.namePt.toLocaleString(language) })}</small> : null}
    </section>
  );
}

// Bản ghép dài cả chục mét thì gợi ý gập theo nhánh, kèm số tờ thật của cách đó.
export function WideTreeNotice({ width, print, onUse, disabled }) {
  const { t } = useLanguage();
  if (!print || print.tooMany) return null;
  return (
    <div className="fte-exportNotice" role="status">
      <span className="material-symbols-outlined" aria-hidden="true">info</span>
      <span>{t("tree.export.tooWide", { width, count: print.count })}</span>
      <button type="button" onClick={onUse} disabled={disabled}>{t("tree.export.useFold")}</button>
    </div>
  );
}
