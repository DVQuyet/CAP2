// Nén ảnh ngoài luồng giao diện. Trên trang chính, trình duyệt chỉ nén lúc rảnh nên ảnh lớn chờ lâu gấp nhiều lần.
// Báo "ready" khi nạp xong: trang chỉ chuyển ảnh sang khi chắc worker chạy được, vì ảnh đã chuyển thì không lấy lại được.
import { rgbaToPredictedRgb } from "../../model/export/pdfWriter.js";

const JPEG_QUALITY = 0.92;

// Ảnh không mất nét cho PDF: điểm ảnh RGB nén zlib (FlateDecode).
async function flate(bitmap) {
  const { width, height } = bitmap;
  const ctx = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const rows = rgbaToPredictedRgb(ctx.getImageData(0, 0, width, height).data, width, height);
  return new Response(new Blob([rows]).stream().pipeThrough(new CompressionStream("deflate"))).blob();
}

async function encode(bitmap, kind) {
  if (kind === "flate") return flate(bitmap);
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  canvas.getContext("bitmaprenderer").transferFromImageBitmap(bitmap);
  return canvas.convertToBlob({ type: `image/${kind}`, quality: JPEG_QUALITY });
}

self.onmessage = async ({ data: { bitmap, kind } }) => {
  try {
    self.postMessage(await encode(bitmap, kind));
  } catch {
    self.postMessage(null);
  }
};
self.postMessage("ready");
