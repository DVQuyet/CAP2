// Gập theo nhánh: từ phần cây đã chọn dựng các trang nét vẽ, rồi ra PDF chữ thật
// hoặc SVG cho phần vẽ ảnh của treeExport.js.
import { planFold } from "../../model/export/foldPlan.js";
import { buildTextPdf } from "../../model/export/pdfTextWriter.js";
import { opsToSvg } from "../../model/export/printOps.js";
import { sheetArea } from "../../model/export/printSheets.js";
import { buildPrintTree } from "../../model/export/printTree.js";
import { exportStats } from "../../model/export/scope.js";
import { TREE_EXPORT_FORMAT } from "./treeExportConfig.js";
import { throwIfAborted } from "./treeExportEncoder.js";
import { foldPages } from "./treeExportFold.js";
import { captionLines } from "./treeExportFrame.js";
import { drawPages, pdfBlob, zipBlob } from "./treeExportPages.js";
import { loadPrintFonts } from "./treeExportPrintFonts.js";
import { createPrintLabels, headerSize, printPalette } from "./treeExportPrintParts.js";
import { exportError } from "./treeExportRaster.js";

export const MAX_PRINT_SHEETS = 150;

export const treeForPrint = (scene) => buildPrintTree(scene);

// Dàn trang, chưa vẽ: dùng cho xem trước và cho bản in thật.
// scene: { people, families, childRows }; tree: từ treeForPrint (dùng lại khi chỉ đổi khổ giấy); fonts: từ loadPrintFonts.
export function composePrint({ scene, tree = treeForPrint(scene), options, treeStyle = {}, clanName, personName, t, fonts, date }) {
  const { measure } = fonts;
  const palette = printPalette(treeStyle.theme);
  const labels = createPrintLabels(t);
  const caption = captionLines({ t, clanName, personName, stats: exportStats(scene.people), scope: options.scope, date });
  const { area } = sheetArea(options.paper, options.orientation);
  const narrow = Math.min(area.width, sheetArea(options.paper).area.width);
  const header = headerSize(caption, options.paper, narrow, measure);
  const titleHeight = options.includeTitle ? header.height : 0;
  const plan = planFold({
    tree, labels, measure, paper: options.paper, orientation: options.orientation, titleHeight,
    namePt: options.namePt, splitGeneration: options.splitGeneration,
  });
  const count = plan.sheets.length;
  return { plan: { ...plan, titleHeight }, palette, labels, caption, header, count, people: scene.people, tooMany: count > MAX_PRINT_SHEETS };
}

// Các trang đã vẽ: [{ page, ops }].
export function drawPrint(print, { options, t, fonts }) {
  const { plan, palette, labels, caption, header, people } = print;
  const { measure } = fonts;
  const lines = plan.blocks.flatMap((block) => block.lines);
  const legend = { t, lines, people, palette, measure, credit: t("tree.export.caption.credit") };
  return foldPages(plan, { palette, t, labels, caption, measure, header, legend, options });
}

// PDF giữ được chữ thật khi phông tải được và có đủ mọi chữ trong trang (tên viết bằng chữ Hán, Nôm thì không).
export const canWriteText = (pages, fonts) => Boolean(fonts.regular) && pages.every(({ ops }) => ops.every((op) => op.type !== "text" || (fonts.regular.has(op.text) && fonts.bold.has(op.text))));

async function deflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Mục lục bấm được của PDF: mỗi khối một mục theo số khối, chữ như dòng của khối đó ở tờ mục lục.
// Bản nhiều tờ có tờ mục lục đứng đầu nên trang của khối lùi một; bản một tờ thì không.
export function printOutline({ plan, labels }, t) {
  const shift = plan.sheets.length > 1 ? 1 : 0;
  return [...plan.blocks].sort((a, b) => a.number - b.number).map((block) => {
    const name = block.person ? `${labels.name(block.person)} (${labels.years({ generation: block.person.generation }, true)})` : t("tree.export.compact.loose");
    return { title: `${block.number}. ${name}`, page: block.page + shift };
  });
}

async function printPdf(pages, { fonts, title, outline, signal, pause, onPage }) {
  const { parts } = await buildTextPdf(pages, {
    fonts, title, outline, deflate: typeof CompressionStream === "function" ? deflate : null,
    onPage: async (index) => {
      throwIfAborted(signal);
      onPage?.(index);
      if (index % 4 === 0) await pause?.();
    },
  });
  throwIfAborted(signal);
  return new Blob(parts, { type: "application/pdf" });
}

const fileNames = (index) => (index ? `to-${String(index).padStart(3, "0")}` : "to-000-muc-luc");

// Xuất trọn vẹn một bố cục in gọn. PDF là chữ thật; phông thiếu chữ hoặc không tải được thì mỗi trang PDF là một ảnh.
export async function exportPrint(input) {
  const { options, t, signal, onProgress, pause, measureCtx } = input;
  onProgress?.("fonts", 0.05);
  const fonts = await loadPrintFonts(measureCtx);
  throwIfAborted(signal);
  onProgress?.("render", 0.2);
  await pause();
  const print = composePrint({ ...input, fonts });
  if (print.tooMany) throw exportError("tooManySheets");
  const pages = drawPrint(print, { options, t, fonts });
  const result = { missingPhotos: 0, sheets: 0, pages: print.count, scaleInfo: null, asImages: false };
  const pdf = options.format === TREE_EXPORT_FORMAT.PDF;
  if (pdf && canWriteText(pages, fonts)) {
    const blob = await printPdf(pages, { fonts, title: print.caption.title, outline: printOutline(print, t), signal, pause, onPage: (index) => onProgress?.("sheet", 0.4 + (index / pages.length) * 0.55, { number: index + 1, total: pages.length }) });
    return { ...result, extension: "pdf", blob };
  }
  const builders = pages.map(({ page, ops }) => async () => ({ page, body: opsToSvg(ops, fonts.family) }));
  // Phông không có (chưa tải được, hoặc chữ Hán, Nôm) thì trình duyệt tự lấy phông của máy cho chữ đó.
  const images = await drawPages(builders, { ...options, fontCss: fonts.css(), signal, onProgress });
  onProgress?.("encode", 0.97);
  const scaleInfo = images.find(({ info }) => info.limited)?.info || images[0].info;
  if (pdf) return { ...result, scaleInfo, asImages: true, extension: "pdf", blob: pdfBlob(images, print.caption.title) };
  if (images.length > 1) return { ...result, scaleInfo, extension: "zip", blob: zipBlob(images, fileNames) };
  return { ...result, scaleInfo, extension: "png", blob: images[0].blob };
}
