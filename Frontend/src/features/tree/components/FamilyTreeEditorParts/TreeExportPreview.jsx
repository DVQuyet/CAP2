import { useMemo } from "react";
import { useLanguage } from "../../../../i18n/LanguageContext";
import { READABLE, isPaper } from "../../model/export/paper.js";

const cardPath = (nodes) => nodes.map(({ x, y, width, height }) => `M${x} ${y}h${width}v${height}h${-width}z`).join("");

// Bản phác của trang: chỉ hai đường gộp (thẻ, đường nối) nên vẽ lại ngay khi đổi lựa chọn, kể cả cây nghìn người.
function PageSketch({ page, options }) {
  const { plan, palette, nodes, lines, bounds, caption, background } = page;
  const cards = useMemo(() => cardPath(nodes), [nodes]);
  const links = useMemo(() => lines.map((line) => line.d).join(" "), [lines]);
  const { width, height } = plan.page;
  const { header, footer, tree, margin } = plan;
  return (
    <svg className="fte-exportSketch" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <rect width={width} height={height} fill={options.includeBackground ? background : palette.surface} />
      {options.includeFrame ? <rect x={margin} y={margin} width={width - margin * 2} height={height - margin * 2} fill="none" stroke={palette.accent} strokeWidth={4 * plan.unit} /> : null}
      {header ? <text x={header.x} y={header.y + 52 * header.scale} fontSize={34 * header.scale} fontWeight="800" fontFamily={palette.titleFont} textAnchor="middle" fill={palette.accent}>{caption.title}</text> : null}
      <g transform={`translate(${tree.x} ${tree.y}) scale(${tree.scale}) translate(${-bounds.x} ${-bounds.y})`}>
        <path d={links} fill="none" stroke={palette.lineStrong} strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
        <path d={cards} fill={palette.surface} stroke={palette.accent} strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </g>
      {footer ? <path d={`M${footer.x} ${footer.y}h${footer.width * footer.scale}`} stroke={palette.border} strokeWidth={2 * footer.scale} /> : null}
    </svg>
  );
}

function ReadableNotice({ estimate, options, onChange, disabled }) {
  const { t, language } = useLanguage();
  const { readability, suggestion } = estimate;
  if (readability.level === READABLE.OK) return null;
  const paper = isPaper(options.paper);
  const size = readability.level === READABLE.TINY ? "Tiny" : "Small";
  const poster = suggestion?.sheets;
  const advice = !paper ? t("tree.export.readable.useSharper") : poster ? t("tree.export.readable.useBranch") : "";
  const suggestedPaper = suggestion ? t(`tree.export.papers.${suggestion.paper}`) : "";
  return (
    <div className={`fte-exportNotice is-${readability.level}`} role="status">
      <span className="material-symbols-outlined" aria-hidden="true">warning</span>
      <span>{t(`tree.export.readable.${paper ? "paper" : "pixel"}${size}`, { value: readability.value.toLocaleString(language) })} {advice}</span>
      {suggestion ? (
        <button type="button" onClick={() => onChange(suggestion)} disabled={disabled}>
          {poster
            ? t("tree.export.readable.usePoster", { paper: suggestedPaper })
            : t("tree.export.readable.usePaper", { paper: `${suggestedPaper} ${t(`tree.export.orientations.${suggestion.orientation}`).toLocaleLowerCase()}` })}
        </button>
      ) : null}
    </div>
  );
}

export default function TreeExportPreview({ form, disabled }) {
  const { t } = useLanguage();
  const { layout: page, options, update, estimate, scene } = form;
  const { raster } = estimate;
  const paper = isPaper(options.paper)
    ? `${t(`tree.export.papers.${options.paper}`)} ${t(`tree.export.orientations.${page.plan.orientation}`).toLocaleLowerCase()}`
    : t("tree.export.papers.fit");
  if (!scene.nodes.length) return <p className="fte-exportPreview fte-exportError" role="status">{t("tree.export.emptyScope")}</p>;
  return (
    <section className="fte-exportPreview" aria-label={t("tree.export.preview")}>
      <PageSketch page={page} options={options} />
      <small className="fte-exportHint">
        {raster ? t("tree.export.previewSize", { paper, width: raster.pixelWidth, height: raster.pixelHeight }) : t("tree.export.previewVector", { paper })}
        {raster?.limited ? ` · ${t("tree.export.previewLimited", { scale: Math.round(raster.scale * 100) / 100 })}` : ""}
      </small>
      <ReadableNotice estimate={estimate} options={options} onChange={update} disabled={disabled} />
    </section>
  );
}
