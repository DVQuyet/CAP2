// Bộ nén ảnh của một lần xuất: dùng chung một worker cho mọi tờ, close() khi xong hoặc khi hủy.
import { PDF_IMAGE } from "../../model/export/pdfWriter.js";
import { WORKER_RESULT, WORKER_START_TIMEOUT_MS, encodeTimeoutMs, runWorkerJob } from "../../model/export/workerJob.js";

const JPEG_QUALITY = 0.92;
export const PNG_IMAGE = "png";

// Có CompressionStream thì PDF chứa ảnh không mất nét; không có (Safari trước 16.4, Firefox trước 113) thì dùng JPEG.
export const canDeflate = () => typeof CompressionStream === "function" && typeof OffscreenCanvas === "function" && typeof Worker === "function";

// Hủy giữa chừng không phải lỗi: hộp thoại nhận ra mã này và không báo gì.
export const cancelledError = () => Object.assign(new Error("tree export: cancelled"), { exportCode: "cancelled" });

export function throwIfAborted(signal) {
  if (signal?.aborted) throw cancelledError();
}

const createWorker = () => new Worker(new URL("./imageEncoder.worker.js", import.meta.url), { type: "module" });

function encodeOnPage(canvas, kind) {
  const type = `image/${kind}`;
  if (canvas.convertToBlob) return canvas.convertToBlob({ type, quality: JPEG_QUALITY });
  return new Promise((resolve) => canvas.toBlob(resolve, type, JPEG_QUALITY));
}

// startWorker: thay được khi thử.
export function createImageEncoder({ signal, startWorker = createWorker } = {}) {
  let worker = null;
  let workerUsable = true;

  const dropWorker = () => {
    worker?.terminate();
    worker = null;
    workerUsable = false;
  };

  // Chỉ dùng worker khi nó đã tự báo chạy được (bị CSP chặn, không tải được mã… thì không báo).
  async function readyWorker() {
    if (worker || !workerUsable) return worker;
    try {
      worker = startWorker();
    } catch {
      workerUsable = false;
      return null;
    }
    const { status } = await runWorkerJob(worker, { timeoutMs: WORKER_START_TIMEOUT_MS, signal });
    if (status !== WORKER_RESULT.DONE) dropWorker();
    throwIfAborted(signal);
    return worker;
  }

  // null: worker hỏng giữa chừng, ảnh trên canvas đã chuyển đi nên phải vẽ lại.
  async function encodeInWorker(canvas, kind) {
    const timeoutMs = encodeTimeoutMs(canvas.width, canvas.height);
    const bitmap = canvas.transferToImageBitmap();
    const { status, data } = await runWorkerJob(worker, { timeoutMs, signal, send: (target) => target.postMessage({ bitmap, kind }, [bitmap]) });
    // Chuyển thành công thì bitmap ở trang đã rỗng, close() không hại gì; gửi lỗi thì đây là chỗ trả bộ nhớ.
    bitmap.close();
    if (status === WORKER_RESULT.DONE) return { kind, blob: data };
    dropWorker();
    throwIfAborted(signal);
    return null;
  }

  return {
    close: dropWorker,
    // Trả { kind, blob, redraw }. blob = null: không nén được (thường do thiếu bộ nhớ); redraw: worker vừa hỏng, vẽ lại
    // cùng cỡ rồi gọi lại, lần sau nén ngay trên trang. kind có thể đổi từ flate sang jpeg khi không có worker.
    async encode(canvas, kind) {
      if (canvas.transferToImageBitmap && await readyWorker()) {
        return await encodeInWorker(canvas, kind) || { kind, blob: null, redraw: true };
      }
      const usable = kind === PDF_IMAGE.FLATE ? PDF_IMAGE.JPEG : kind;
      const blob = await Promise.resolve(encodeOnPage(canvas, usable)).catch(() => null);
      throwIfAborted(signal);
      return { kind: usable, blob };
    },
  };
}
