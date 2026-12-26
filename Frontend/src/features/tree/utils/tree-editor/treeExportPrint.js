// Hai bố cục in gọn (gập theo nhánh, danh sách phả hệ): từ phần cây đã chọn dựng các trang nét vẽ, rồi ra PDF chữ thật
// hoặc SVG cho phần vẽ ảnh của treeExport.js.
import { planFold } from "../../model/export/foldPlan.js";
import { planList } from "../../model/export/listPlan.js";
import { PT_PER_PX } from "../../model/export/paper.js";
import { buildTextPdf } from "../../model/export/pdfTextWriter.js";
import { opsToSvg } from "../../model/export/printOps.js";
import { PRINT_LAYOUT, sheetArea } from "../../model/export/printSheets.js";
import { buildPrintTree } from "../../model/export/printTree.js";
import { exportStats } from "../../model/export/scope.js";
import { TREE_EXPORT_FORMAT } from "./treeExportConfig.js";
import { throwIfAborted } from "./treeExportEncoder.js";
import { foldPages } from "./treeExportFold.js";
import { captionLines } from "./treeExportFrame.js";
import { listPages } from "./treeExportList.js";
import { drawPages, pdfBlob, zipBlob } from "./treeExportPages.js";
import { loadPrintFonts } from "./treeExportPrintFonts.js";
import { createPrintLabels, headerSize, printPalette } from "./treeExportPrintParts.js";
import { exportError } from "./treeExportRaster.js";

export const MAX_PRINT_SHEETS = 150;
const LIST_HINT = 1.9; // dòng giải thích dưới tiêu đề của danh sách (em)

export const treeForPrint = (scene) => buildPrintTree(scene);

// Dàn trang, chưa vẽ: dùng cho xem trước và cho bản in thật.
// scene: { people, families, childRows }; tree: từ treeForPrint (dùng lại khi chỉ đổi khổ giấy); fonts: từ loadPrintFonts.
export function composePrint({ scene, tree = treeForPrint(scene), options, treeStyle = {}, clanName, personName, t, fonts, date }) {
  const { measure } = fonts;
  const list = options.layout === PRINT_LAYOUT.LIST;
  const palette = printPalette(treeStyle.theme);
  const labels = createPrintLabels(t);
  const caption = captionLines({ t, clanName, personName, stats: exportStats(scene.people), scope: options.scope, date });
  const { area } = sheetArea(options.paper, options.orientation);
  const narrow = Math.min(area.width, sheetArea(options.paper).area.width);
  const header = headerSize(caption, options.paper, narrow, measure);
  const hint = list && options.includeFooter ? (options.listPt / PT_PER_PX) * LIST_HINT : 0;
  const titleHeight = (options.includeTitle ? header.height : 0) + hint;
  const common = { tree, labels, measure, paper: options.paper, orientation: options.orientation, titleHeight };
  const plan = list ? planList({ ...common, namePt: options.listPt }) : planFold({ ...common, namePt: options.namePt, splitGeneration: options.splitGeneration });
  const count = list ? plan.pages.length : plan.sheets.length;
  return { list, plan: { ...plan, titleHeight }, palette, labels, caption, header, count, people: scene.people, tooMany: count > MAX_PRINT_SHEETS };
}

// Các trang đã vẽ: [{ page, ops }].
export function drawPrint(print, { options, t, fonts }) {
  const { list, plan, palette, labels, caption, header, people } = print;
  const { measure } = fonts;
  const lines = list ? [] : plan.blocks.flatMap((block) => block.lines);
  const legend = { t, lines, people, palette, measure, credit: t("tree.export.caption.credit") };
  return (list ? listPages : foldPages)(plan, { palette, t, labels, caption, measure, header, legend, options });
}

// PDF giữ được chữ thật khi phông tải được và có đủ mọi chữ trong trang (tên viết bằng chữ Hán, Nôm thì không).
export const canWriteText = (pages, fonts) => Boolean(fonts.regular) && pages.every(({ ops }) => ops.every((op) => op.type !== "text" || (fonts.regular.has(op.text) && fonts.bold.has(op.text))));

async function deflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function printPdf(pages, { fonts, title, signal, pause, onPage }) {
  const { parts } = await buildTextPdf(pages, {
    fonts, title, deflate: typeof CompressionStream === "function" ? deflate : null,
    onPage: async (index) => {
      throwIfAborted(signal);
      onPage?.(index);
      if (index % 4 === 0) await pause?.();
    },
  });
  throwIfAborted(signal);
  return new Blob(parts, { type: "application/pdf" });
}

const fileNames = {
  [PRINT_LAYOUT.FOLD]: (index) => (index ? `to-${String(index).padStart(3, "0")}` : "to-000-muc-luc"),
  [PRINT_LAYOUT.LIST]: (index) => `trang-${String(index + 1).padStart(3, "0")}`,
};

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
    const blob = await printPdf(pages, { fonts, title: print.caption.title, signal, pause, onPage: (index) => onProgress?.("sheet", 0.4 + (index / pages.length) * 0.55, { number: index + 1, total: pages.length }) });
    return { ...result, extension: "pdf", blob };
  }
  const builders = pages.map(({ page, ops }) => async () => ({ page, body: opsToSvg(ops, fonts.family) }));
  // Phông không có (chưa tải được, hoặc chữ Hán, Nôm) thì trình duyệt tự lấy phông của máy cho chữ đó.
  const images = await drawPages(builders, { ...options, fontCss: fonts.css(), signal, onProgress });
  onProgress?.("encode", 0.97);
  const scaleInfo = images.find(({ info }) => info.limited)?.info || images[0].info;
  if (pdf) return { ...result, scaleInfo, asImages: true, extension: "pdf", blob: pdfBlob(images, print.caption.title) };
  if (images.length > 1) return { ...result, scaleInfo, extension: "zip", blob: zipBlob(images, fileNames[options.layout]) };
  return { ...result, scaleInfo, extension: "png", blob: images[0].blob };
}
