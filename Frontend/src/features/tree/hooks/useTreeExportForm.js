import { useMemo, useState } from "react";
import { READABLE, isPaper, nameReadability, suggestPaper } from "../model/export/paper.js";
import { scopeNeedsPerson } from "../model/export/scope.js";
import { DEFAULT_TREE_EXPORT_OPTIONS, TREE_EXPORT_FORMAT } from "../utils/tree-editor/treeExportConfig";
import { expectedRaster } from "../utils/tree-editor/treeExportRaster";
import { composeExportPage } from "../utils/tree-editor/treeExportSvg";
import { measureExportText } from "../utils/tree-editor/treeExport";
import { fullName } from "../utils/tree-editor/treePersonUtils";

// Lựa chọn trong hộp xuất ảnh và bố cục dự kiến của ảnh: cỡ ảnh, cỡ chữ tên người, khổ giấy nên dùng.
export function useTreeExportForm({ exporting, treeStyle, t }) {
  const { buildScene, defaultPersonId, people, clanName } = exporting;
  const [options, setOptions] = useState(() => ({ ...DEFAULT_TREE_EXPORT_OPTIONS, personId: defaultPersonId }));
  const update = (patch) => setOptions((current) => ({ ...current, ...patch }));

  const scene = useMemo(() => buildScene(options.scope, options.personId), [buildScene, options.personId, options.scope]);
  const person = useMemo(() => people.find((item) => Number(item.id) === Number(options.personId)), [options.personId, people]);
  const personName = scopeNeedsPerson(options.scope) ? fullName(person, t("tree.card.fallbackName")) : "";
  const page = useMemo(
    () => composeExportPage({ scene, options, treeStyle, clanName, personName, t, measure: measureExportText }),
    [clanName, options, personName, scene, t, treeStyle],
  );
  const estimate = useMemo(() => {
    const raster = options.format === TREE_EXPORT_FORMAT.SVG ? null : expectedRaster(page.plan.page, options.quality);
    const readability = nameReadability({ plan: page.plan, nameSize: page.nameSize, rasterScale: raster?.scale ?? null });
    const suggestion = isPaper(options.paper) && readability.level !== READABLE.OK ? suggestPaper(page.request, page.nameSize) : null;
    return { raster, readability, suggestion };
  }, [options.format, options.paper, options.quality, page]);

  return { options, update, scene, personName, page, estimate, total: people.length };
}
