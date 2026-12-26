// Xuất ảnh cây gia phả: từ phần cây đã chọn dựng trang SVG, rồi lưu thẳng SVG hoặc rasterize thành PNG.
import { withMediaAccess } from "../../../../shared/utils/media";
import { normalizeExportScale } from "../../model/export/canvasLimits.js";
import { collectAvatarSources, loadExportAvatars } from "./treeExportAvatars.js";
import { DEFAULT_TREE_EXPORT_OPTIONS, TREE_EXPORT_FORMAT, TREE_EXPORT_MODE } from "./treeExportConfig.js";
import { loadEmbeddedFontCss, waitForExportFonts } from "./treeExportFonts.js";
import { nextFrame, rasterizeToPng } from "./treeExportRaster.js";
import { buildPageSvg, composeExportPage, svgDocument } from "./treeExportSvg.js";

// Trang tính bằng px ở 96 dpi (model/export/paper.js), nên 1x = 96 dpi.
const BASE_DPI = 96;
let sharedCtx = null;

export function exportMeasureContext() {
  if (!sharedCtx) sharedCtx = document.createElement("canvas").getContext("2d");
  return sharedCtx;
}

export function measureExportText(font, text) {
  const ctx = exportMeasureContext();
  ctx.font = font;
  return ctx.measureText(text).width;
}

export function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.download = fileName;
  link.href = url;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Điện thoại có thể đọc file chậm: giữ URL lâu hơn một chút.
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function normalizeExportOptions(options = {}) {
  const merged = { ...DEFAULT_TREE_EXPORT_OPTIONS, ...options };
  return {
    ...merged,
    format: merged.format === TREE_EXPORT_FORMAT.SVG ? TREE_EXPORT_FORMAT.SVG : TREE_EXPORT_FORMAT.PNG,
    mode: merged.mode === TREE_EXPORT_MODE.OVERVIEW ? TREE_EXPORT_MODE.OVERVIEW : TREE_EXPORT_MODE.DETAIL,
    quality: normalizeExportScale(merged.quality),
  };
}

// scene: { people, nodes, lines } của phần cây cần xuất. Trả { blob, extension, scaleInfo, missingPhotos }.
export async function exportTree({ scene, options: rawOptions, treeStyle, clanName, personName, directIds = [], t, onProgress }) {
  const options = normalizeExportOptions(rawOptions);
  const overview = options.mode === TREE_EXPORT_MODE.OVERVIEW;
  onProgress?.("fonts", 0.05);
  await waitForExportFonts();
  const fontCss = await loadEmbeddedFontCss();
  // Chế độ tổng quan chỉ vẽ tên nên không tải ảnh.
  const sources = options.includeAvatars && !overview ? collectAvatarSources(scene.nodes) : [];
  if (sources.length) onProgress?.("photos", 0.2);
  const { avatars, missing: missingPhotos } = await loadExportAvatars(sources, { resolveUrl: withMediaAccess });

  onProgress?.("render", 0.4);
  await nextFrame();
  const layout = composeExportPage({ scene, options, treeStyle, clanName, personName, t, measure: measureExportText });
  const body = await buildPageSvg(layout, {
    options, overview, avatars, t, measureCtx: exportMeasureContext(), pause: nextFrame, directIds: new Set(directIds.map(Number)),
  });
  const { page } = layout.plan;
  if (options.format === TREE_EXPORT_FORMAT.SVG) {
    onProgress?.("encode", 0.95);
    // Khổ giấy ghi cỡ bằng mm để in ra đúng khổ.
    const size = page.widthMm ? { width: `${page.widthMm}mm`, height: `${page.heightMm}mm` } : page;
    const svg = svgDocument(body, { page, size, fontCss });
    return { blob: new Blob([svg], { type: "image/svg+xml;charset=utf-8" }), extension: "svg", scaleInfo: null, missingPhotos };
  }
  onProgress?.("raster", 0.5);
  const { blob, info } = await rasterizeToPng((size) => svgDocument(body, { page, size, fontCss }), page, options.quality, {
    dpiBase: BASE_DPI,
    onTile: (ratio) => onProgress?.(ratio < 1 ? "raster" : "encode", 0.5 + ratio * 0.4),
  });
  return { blob, extension: "png", scaleInfo: info, missingPhotos };
}
