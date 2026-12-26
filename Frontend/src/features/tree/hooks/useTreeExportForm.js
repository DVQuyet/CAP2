import { useMemo, useState } from "react";
import { PAPER, READABLE, isPaper, nameReadability, suggestPaper } from "../model/export/paper.js";
import { scopeNeedsPerson } from "../model/export/scope.js";
import { DEFAULT_TREE_EXPORT_OPTIONS, TREE_EXPORT_FORMAT } from "../utils/tree-editor/treeExportConfig";
import { expectedRaster } from "../utils/tree-editor/treeExportRaster";
import { composeExportPage, composePoster } from "../utils/tree-editor/treeExportSvg";
import { isPosterExport, measureExportText } from "../utils/tree-editor/treeExport";
import { fullName } from "../utils/tree-editor/treePersonUtils";

// Đổi một lựa chọn có thể làm lựa chọn khác hết nghĩa: ghép nhiều tờ không có SVG.
function applyPatch(current, patch) {
  const next = { ...current, ...patch };
  if (isPosterExport(next) && next.format === TREE_EXPORT_FORMAT.SVG) next.format = TREE_EXPORT_FORMAT.PDF;
  return next;
}

// Độ nét, cỡ chữ in ra và gợi ý khi chữ quá nhỏ: đổi khổ giấy, hoặc ghép nhiều tờ.
function estimatePage(page, options) {
  const raster = options.format === TREE_EXPORT_FORMAT.SVG ? null : expectedRaster(page.plan.page, options.quality);
  const readability = nameReadability({ plan: page.plan, nameSize: page.nameSize, rasterScale: raster?.scale ?? null });
  if (readability.level === READABLE.OK) return { raster, readability, suggestion: null };
  const paper = isPaper(options.paper) ? suggestPaper(page.request, page.nameSize) : null;
  const suggestion = paper || { sheets: "many", format: TREE_EXPORT_FORMAT.PDF, orientation: "auto", paper: isPaper(options.paper) ? options.paper : PAPER.A3 };
  return { raster, readability, suggestion };
}

// Lựa chọn trong hộp xuất ảnh và bố cục dự kiến: một trang (page) hoặc tấm ghép nhiều tờ (sheets).
export function useTreeExportForm({ exporting, treeStyle, t }) {
  const { buildScene, start, people, clanName } = exporting;
  const [options, setOptions] = useState(() => ({ ...DEFAULT_TREE_EXPORT_OPTIONS, ...start }));
  const update = (patch) => setOptions((current) => applyPatch(current, patch));

  const scene = useMemo(() => buildScene(options.scope, options.personId), [buildScene, options.personId, options.scope]);
  const person = useMemo(() => people.find((item) => Number(item.id) === Number(options.personId)), [options.personId, people]);
  const personName = scopeNeedsPerson(options.scope) ? fullName(person, t("tree.card.fallbackName")) : "";
  const isPoster = isPosterExport(options);
  const layout = useMemo(
    () => (isPoster ? composePoster : composeExportPage)({ scene, options, treeStyle, clanName, personName, t, measure: measureExportText }),
    [clanName, isPoster, options, personName, scene, t, treeStyle],
  );
  const estimate = useMemo(() => (isPoster ? null : estimatePage(layout, options)), [isPoster, layout, options]);
  const canExport = scene.nodes.length > 0 && !layout.poster?.tooMany;

  return { options, update, scene, personName, layout, isPoster, estimate, canExport, total: people.length };
}
