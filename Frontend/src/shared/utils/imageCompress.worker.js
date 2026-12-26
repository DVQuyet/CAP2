// Nén ảnh ở luồng riêng để giao diện không khựng. compressImage.js tạo và tắt worker này.
import { decodeBitmap, encodeImage } from "./imageEncode.js";

const env = {
  decode: decodeBitmap,
  canvas: (width, height) => new OffscreenCanvas(width, height),
  toBlob: (canvas, type, quality) => canvas.convertToBlob({ type, quality }),
};

self.onmessage = async ({ data: { file, preset } }) => {
  try {
    const blob = await encodeImage(file, preset, env);
    self.postMessage({ blob: blob === file ? null : blob });
  } catch (error) {
    self.postMessage({ error: String(error?.message || error) });
  }
};
