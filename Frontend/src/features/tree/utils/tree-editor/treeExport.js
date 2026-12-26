// Xuất cây gia phả: từ phần cây đã chọn dựng trang SVG, rồi lưu thẳng SVG hoặc vẽ thành PNG, PDF, nhiều tờ để ghép.
import { withMediaAccess } from "../../../../shared/utils/media";
import { normalizeExportScale } from "../../model/export/canvasLimits.js";
import { isPaper } from "../../model/export/paper.js";
import { PDF_IMAGE, buildPdf, pdfPageSize } from "../../model/export/pdfWriter.js";
import { buildZip } from "../../model/export/zipWriter.js";
import { collectAvatarSources, loadExportAvatars } from "./treeExportAvatars.js";
import { DEFAULT_TREE_EXPORT_OPTIONS, TREE_EXPORT_FORMAT, TREE_EXPORT_MODE } from "./treeExportConfig.js";
import { loadEmbeddedFontCss, waitForExportFonts } from "./treeExportFonts.js";
import { PNG_IMAGE, canDeflate, cancelledError, createImageEncoder, throwIfAborted } from "./treeExportEncoder.js";
import { guideSheetSvg, posterSheetSvg } from "./treeExportPoster.js";
import { exportError, nextFrame, rasterizeSvg } from "./treeExportRaster.js";
import { buildPageSvg, composeExportPage, composePoster, svgDocument } from "./treeExportSvg.js";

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
  // Điện thoại đọc file chậm, tệp nhiều tờ nặng hàng chục MB: giữ URL đủ lâu rồi mới trả bộ nhớ.
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// Ghép nhiều tờ chỉ có nghĩa với khổ giấy thật.
export const isPosterExport = ({ sheets, paper }) => sheets === "many" && isPaper(paper);

function normalizeExportOptions(options = {}) {
  const merged = { ...DEFAULT_TREE_EXPORT_OPTIONS, ...options };
  const known = Object.values(TREE_EXPORT_FORMAT).includes(merged.format) ? merged.format : TREE_EXPORT_FORMAT.PNG;
  return {
    ...merged,
    format: isPosterExport(merged) && known === TREE_EXPORT_FORMAT.SVG ? TREE_EXPORT_FORMAT.PDF : known,
    mode: merged.mode === TREE_EXPORT_MODE.OVERVIEW ? TREE_EXPORT_MODE.OVERVIEW : TREE_EXPORT_MODE.DETAIL,
    quality: normalizeExportScale(merged.quality),
  };
}

// Vẽ một trang thành ảnh. page: { page, body } với body là phần ruột SVG.
const rasterizePage = ({ page, body }, fontCss, scale, settings) => rasterizeSvg((size) => svgDocument(body, { page, size, fontCss }), page, scale, settings);

const bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer());

// Khổ giấy ghi cỡ bằng mm để SVG in ra đúng khổ.
const printSize = (page) => (page.widthMm ? { width: `${page.widthMm}mm`, height: `${page.heightMm}mm` } : page);

function pdfBlob(images, title) {
  const { parts } = buildPdf(images.map(({ page, image }) => ({ ...pdfPageSize(page), image })), { title });
  return new Blob(parts, { type: "application/pdf" });
}

function zipBlob(images) {
  const names = images.map((_, index) => (index ? `to-${String(index).padStart(3, "0")}.png` : "to-000-so-do-ghep.png"));
  const { parts } = buildZip(images.map(({ image }, index) => ({ name: names[index], data: image.data })));
  return new Blob(parts, { type: "application/zip" });
}

// Các trang cần vẽ: một trang, hoặc tờ hướng dẫn rồi tới từng tờ ghép. Mỗi phần tử là hàm để chỉ giữ một trang trong bộ nhớ.
function pageBuilders(input, drawing) {
  if (!isPosterExport(input.options)) {
    const layout = composeExportPage(input);
    return { layout, builders: [async () => ({ page: layout.plan.page, body: await buildPageSvg(layout, drawing) })] };
  }
  const layout = composePoster(input);
  if (layout.poster.tooMany) throw exportError("tooManySheets");
  return {
    layout,
    builders: [
      async () => ({ page: layout.poster.page, body: guideSheetSvg(layout, drawing) }),
      ...layout.poster.sheets.map((sheet) => () => posterSheetSvg(layout, sheet, drawing)),
    ],
  };
}

async function drawPages(builders, { options, fontCss, signal, onProgress }) {
  const poster = builders.length > 1;
  const pdf = options.format === TREE_EXPORT_FORMAT.PDF;
  const kind = !pdf ? PNG_IMAGE : canDeflate() ? PDF_IMAGE.FLATE : PDF_IMAGE.JPEG;
  const encoder = createImageEncoder({ signal });
  const images = [];
  try {
    for (let index = 0; index < builders.length; index += 1) {
      throwIfAborted(signal);
      const progress = (ratio) => onProgress?.(poster ? "sheet" : ratio < 1 ? "raster" : "encode", 0.4 + ((index + ratio * 0.9) / builders.length) * 0.55, { number: index + 1, total: builders.length });
      progress(0);
      const drawn = await builders[index]();
      const { info, kind: used, blob } = await rasterizePage(drawn, fontCss, options.quality, { encoder, kind, paper: pdf, signal, dpiBase: BASE_DPI, onTile: progress });
      // PNG một trang giữ nguyên dạng Blob để không chép ảnh lớn thêm lần nữa.
      images.push({ page: drawn.page, info, blob, image: poster || pdf ? { kind: used, width: info.pixelWidth, height: info.pixelHeight, data: await bytesOf(blob) } : null });
    }
    return images;
  } finally {
    encoder.close();
  }
}

async function runExport({ scene, options: rawOptions, treeStyle, clanName, personName, directIds = [], t, onProgress, signal }) {
  const options = normalizeExportOptions(rawOptions);
  const overview = options.mode === TREE_EXPORT_MODE.OVERVIEW;
  onProgress?.("fonts", 0.05);
  await waitForExportFonts();
  const fontCss = await loadEmbeddedFontCss();
  throwIfAborted(signal);
  const drawing = { options, overview, avatars: new Map(), t, measureCtx: exportMeasureContext(), pause: nextFrame, directIds: new Set(directIds.map(Number)) };
  const { layout, builders } = pageBuilders({ scene, options, treeStyle, clanName, personName, t, measure: measureExportText }, drawing);
  // Chế độ tổng quan chỉ vẽ tên nên không tải ảnh.
  const sources = options.includeAvatars && !overview ? collectAvatarSources(scene.nodes) : [];
  if (sources.length) onProgress?.("photos", 0.2);
  const photos = await loadExportAvatars(sources, { resolveUrl: withMediaAccess, zoom: layout.plan?.tree.scale, signal });
  throwIfAborted(signal);
  drawing.avatars = photos.avatars;
  const result = { missingPhotos: photos.missing, sheets: layout.poster?.sheets.length || 0, scaleInfo: null };

  onProgress?.("render", 0.4);
  await nextFrame();
  if (options.format === TREE_EXPORT_FORMAT.SVG) {
    const { page, body } = await builders[0]();
    onProgress?.("encode", 0.95);
    return { ...result, extension: "svg", blob: new Blob([svgDocument(body, { page, size: printSize(page), fontCss })], { type: "image/svg+xml;charset=utf-8" }) };
  }
  const images = await drawPages(builders, { options, fontCss, signal, onProgress });
  onProgress?.("encode", 0.97);
  const scaleInfo = images.find(({ info }) => info.limited)?.info || images[0].info;
  if (options.format === TREE_EXPORT_FORMAT.PDF) return { ...result, scaleInfo, extension: "pdf", blob: pdfBlob(images, layout.caption.title) };
  if (images.length > 1) return { ...result, scaleInfo, extension: "zip", blob: zipBlob(images) };
  return { ...result, scaleInfo, extension: "png", blob: images[0].blob };
}

// scene: { people, nodes, lines } của phần cây cần xuất. signal: hủy giữa chừng, có tác dụng ngay dù đang chờ font, ảnh hay worker;
// phần chạy dở tự dừng ở điểm kiểm tra kế tiếp và không tải tệp nào xuống.
// Trả { blob, extension, scaleInfo, missingPhotos, sheets } với sheets là số tờ của tấm ghép (0 = một trang).
export function exportTree(input) {
  const { signal } = input;
  if (!signal) return runExport(input);
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(cancelledError());
    signal.addEventListener("abort", onAbort, { once: true });
    runExport(input).then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}
