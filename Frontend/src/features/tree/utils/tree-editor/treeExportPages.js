// Vẽ nhiều trang thành ảnh rồi gói thành PDF hoặc ZIP; dùng chung cho bản một trang, bản ghép và bản in gọn.
import { PDF_IMAGE, buildPdf, pdfPageSize } from "../../model/export/pdfWriter.js";
import { buildZip } from "../../model/export/zipWriter.js";
import { TREE_EXPORT_FORMAT } from "./treeExportConfig.js";
import { PNG_IMAGE, canDeflate, createImageEncoder, throwIfAborted } from "./treeExportEncoder.js";
import { rasterizeSvg } from "./treeExportRaster.js";
import { svgDocument } from "./treeExportSvg.js";

// Trang tính bằng px ở 96 dpi (model/export/paper.js), nên 1x = 96 dpi.
const BASE_DPI = 96;

// Vẽ một trang thành ảnh. page: { page, body } với body là phần ruột SVG.
const rasterizePage = ({ page, body }, fontCss, scale, settings) => rasterizeSvg((size) => svgDocument(body, { page, size, fontCss }), page, scale, settings);

const bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer());

export function pdfBlob(images, title) {
  const { parts } = buildPdf(images.map(({ page, image }) => ({ ...pdfPageSize(page), image })), { title });
  return new Blob(parts, { type: "application/pdf" });
}

const posterName = (index) => (index ? `to-${String(index).padStart(3, "0")}` : "to-000-so-do-ghep");

// nameOf(index): tên tệp của từng trang, không kèm đuôi.
export function zipBlob(images, nameOf = posterName) {
  const { parts } = buildZip(images.map(({ image }, index) => ({ name: `${nameOf(index)}.png`, data: image.data })));
  return new Blob(parts, { type: "application/zip" });
}

// Vẽ lần lượt từng trang thành ảnh. builders: hàm trả { page, body } nên mỗi lúc chỉ giữ một trang trong bộ nhớ.
export async function drawPages(builders, { format, quality, fontCss, signal, onProgress }) {
  const poster = builders.length > 1;
  const pdf = format === TREE_EXPORT_FORMAT.PDF;
  const kind = !pdf ? PNG_IMAGE : canDeflate() ? PDF_IMAGE.FLATE : PDF_IMAGE.JPEG;
  const encoder = createImageEncoder({ signal });
  const images = [];
  try {
    for (let index = 0; index < builders.length; index += 1) {
      throwIfAborted(signal);
      const progress = (ratio) => onProgress?.(poster ? "sheet" : ratio < 1 ? "raster" : "encode", 0.4 + ((index + ratio * 0.9) / builders.length) * 0.55, { number: index + 1, total: builders.length });
      progress(0);
      const drawn = await builders[index]();
      const { info, kind: used, blob } = await rasterizePage(drawn, fontCss, quality, { encoder, kind, paper: pdf, signal, dpiBase: BASE_DPI, onTile: progress });
      // PNG một trang giữ nguyên dạng Blob để không chép ảnh lớn thêm lần nữa.
      images.push({ page: drawn.page, info, blob, image: poster || pdf ? { kind: used, width: info.pixelWidth, height: info.pixelHeight, data: await bytesOf(blob) } : null });
    }
    return images;
  } finally {
    encoder.close();
  }
}
