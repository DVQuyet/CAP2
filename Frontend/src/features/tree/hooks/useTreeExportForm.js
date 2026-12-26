import { useMemo, useState } from "react";
import { getCurrentUser } from "../../../shared/utils/auth";
import { PAPER, READABLE, isPaper, nameReadability, suggestPaper } from "../model/export/paper.js";
import { scopeNeedsPerson } from "../model/export/scope.js";
import { posterSizeCm } from "../model/export/posterPlan.js";
import { PRINT_LAYOUT, isCompactLayout } from "../model/export/printSheets.js";
import { DEFAULT_TREE_EXPORT_OPTIONS, TREE_EXPORT_FORMAT } from "../utils/tree-editor/treeExportConfig";
import { expectedRaster } from "../utils/tree-editor/treeExportRaster";
import { composeExportPage, composePoster } from "../utils/tree-editor/treeExportSvg";
import { isPosterExport, measureExportText } from "../utils/tree-editor/treeExport";
import { treeForPrint } from "../utils/tree-editor/treeExportPrint.js";
import { fullName } from "../utils/tree-editor/treePersonUtils";
import { useTreePrintPlan } from "./useTreePrintPlan.js";

// Tấm ghép dài hơn mức này thì khó dán, khó treo: gợi ý gập theo nhánh.
const EASY_WIDTH_CM = 200;
const BOOK_PATHS = { member: "/user/genealogy-book", manager: "/manager/genealogy-book" };

// Bố cục in gọn luôn có khổ giấy và mặc định ra PDF chữ thật. Đang chọn sẵn một khổ giấy thì giữ khổ đó.
function layoutPatch(current, layout) {
  if (!isCompactLayout(layout)) return { layout };
  return { layout, paper: isPaper(current.paper) ? current.paper : PAPER.A3, orientation: "auto", format: TREE_EXPORT_FORMAT.PDF };
}

// Đổi một lựa chọn có thể làm lựa chọn khác hết nghĩa: ghép nhiều tờ không có SVG.
function applyPatch(current, patch) {
  const next = { ...current, ...(patch.layout && patch.layout !== current.layout ? layoutPatch(current, patch.layout) : null), ...patch };
  if (isPosterExport(next) && next.format === TREE_EXPORT_FORMAT.SVG) next.format = TREE_EXPORT_FORMAT.PDF;
  return next;
}

// Độ nét, cỡ chữ in ra và gợi ý khi chữ quá nhỏ: đổi khổ giấy, hoặc gập theo nhánh.
function estimatePage(page, options) {
  const raster = options.format === TREE_EXPORT_FORMAT.SVG ? null : expectedRaster(page.plan.page, options.quality);
  const readability = nameReadability({ plan: page.plan, nameSize: page.nameSize, rasterScale: raster?.scale ?? null });
  if (readability.level === READABLE.OK) return { raster, readability, suggestion: null };
  const paper = isPaper(options.paper) ? suggestPaper(page.request, page.nameSize) : null;
  const suggestion = paper || { layout: PRINT_LAYOUT.FOLD };
  return { raster, readability, suggestion };
}

// Lựa chọn trong hộp xuất ảnh và bố cục dự kiến: một trang (page), tấm ghép nhiều tờ (sheets) hoặc bản in gọn (print).
export function useTreeExportForm({ exporting, treeStyle, t }) {
  const { buildScene, start, people, clanName } = exporting;
  const [options, setOptions] = useState(() => ({ ...DEFAULT_TREE_EXPORT_OPTIONS, ...start }));
  const update = (patch) => setOptions((current) => applyPatch(current, patch));

  const scene = useMemo(() => buildScene(options.scope, options.personId), [buildScene, options.personId, options.scope]);
  const person = useMemo(() => people.find((item) => Number(item.id) === Number(options.personId)), [options.personId, people]);
  const personName = scopeNeedsPerson(options.scope) ? fullName(person, t("tree.card.fallbackName")) : "";
  const isPoster = isPosterExport(options);
  const isCompact = isCompactLayout(options.layout);
  const layout = useMemo(
    () => isCompact ? null : (isPoster ? composePoster : composeExportPage)({ scene, options, treeStyle, clanName, personName, t, measure: measureExportText }),
    [clanName, isCompact, isPoster, options, personName, scene, t, treeStyle],
  );
  const estimate = useMemo(() => (isPoster || isCompact ? null : estimatePage(layout, options)), [isCompact, isPoster, layout, options]);
  // Bản in gọn: tính cho chính nó, hoặc tính thử để gợi ý khi tấm ghép quá dài.
  const tooWide = isPoster && posterSizeCm(layout.poster).width > EASY_WIDTH_CM;
  const printTree = useMemo(() => (isCompact || tooWide ? treeForPrint(scene) : null), [isCompact, scene, tooWide]);
  const request = useMemo(() => {
    if (!printTree || !scene.people.length) return null;
    const wanted = isCompact ? options : { ...options, ...layoutPatch(options, PRINT_LAYOUT.FOLD) };
    return { scene, tree: printTree, options: wanted, treeStyle, clanName, personName, t };
  }, [clanName, isCompact, options, personName, printTree, scene, t, treeStyle]);
  const print = useTreePrintPlan(request);
  const canExport = scene.nodes.length > 0 && !layout?.poster?.tooMany && !(isCompact && print?.tooMany);

  return {
    options, update, scene, personName, layout, isPoster, isCompact, estimate, canExport, total: people.length,
    printTree, print: isCompact ? print : null, foldPrint: isCompact ? null : print, bookPath: BOOK_PATHS[getCurrentUser()?.role_name],
  };
}
