// Thu nhỏ ảnh trong trình duyệt trước khi tải lên: ảnh chụp điện thoại (5–20 MB) còn vài trăm KB, xoay đúng chiều,
// bỏ vị trí GPS. Ảnh nhỏ sẵn, ảnh động và tệp không phải ảnh giữ nguyên.
import { decodeBitmap, encodeImage } from "./imageEncode.js";
import { IMAGE_PURPOSES, renameFor } from "./imagePlan.js";

function decodeWithImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => resolve({ image, width: image.naturalWidth, height: image.naturalHeight, close: () => URL.revokeObjectURL(url) });
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("IMAGE_UNREADABLE")); };
    image.src = url;
  });
}

const pageEnv = {
  decode: (file) => (typeof createImageBitmap === "function" ? decodeBitmap(file).catch(() => decodeWithImage(file)) : decodeWithImage(file)),
  canvas: (width, height) => Object.assign(document.createElement("canvas"), { width, height }),
  toBlob: (canvas, type, quality) => new Promise((resolve) => { canvas.toBlob(resolve, type, quality); }),
};

function encodeInWorker(file, preset) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./imageCompress.worker.js", import.meta.url), { type: "module" });
    const finish = (settle, value) => { worker.terminate(); settle(value); };
    worker.onmessage = ({ data }) => (data.error ? finish(reject, new Error(data.error)) : finish(resolve, data.blob || file));
    worker.onerror = () => finish(reject, new Error("IMAGE_WORKER_FAILED"));
    worker.postMessage({ file, preset });
  });
}

async function encode(file, preset) {
  if (typeof Worker === "function" && typeof OffscreenCanvas === "function" && typeof createImageBitmap === "function") {
    // Worker không chạy được hoặc không đọc được ảnh: thử lại ở luồng chính, nơi <img> đọc được nhiều định dạng hơn.
    try { return await encodeInWorker(file, preset); } catch { /* thử cách dưới */ }
  }
  return encodeImage(file, preset, pageEnv);
}

// purpose: "avatar" | "photo". maxBytes: giới hạn của máy chủ nếu nhỏ hơn mức đích. Ảnh không đọc được thì ném lỗi.
export async function compressImage(file, { purpose = "photo", maxBytes = Infinity } = {}) {
  if (!file.type?.startsWith("image/")) return file;
  const preset = IMAGE_PURPOSES[purpose];
  const blob = await encode(file, { ...preset, targetBytes: Math.min(preset.targetBytes, maxBytes) });
  return blob === file ? file : new File([blob], renameFor(file.name, blob.type), { type: blob.type, lastModified: file.lastModified });
}
