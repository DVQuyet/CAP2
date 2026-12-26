// Giao một việc cho worker mà không bao giờ chờ vô hạn: worker im lặng, báo lỗi, không nhận được dữ liệu hay
// người dùng hủy đều kết thúc rõ ràng. Không đụng DOM nên thử được bằng worker giả.
export const WORKER_START_TIMEOUT_MS = 8000;
const BASE_TIMEOUT_MS = 15000;
const MS_PER_MEGAPIXEL = 1500;

export const WORKER_RESULT = {
  DONE: "done", // worker trả lời (dữ liệu có thể null: worker chạy được nhưng việc này không làm nổi)
  FAILED: "failed", // worker hỏng hoặc không trả lời: bỏ worker này
  ABORTED: "aborted",
};

// Thời gian chờ nén theo số điểm ảnh. Máy bàn mất khoảng 60 ms mỗi triệu điểm, nên mức này đủ cho điện thoại chậm hơn hai chục lần.
export const encodeTimeoutMs = (width, height) => Math.round(BASE_TIMEOUT_MS + (width * height * MS_PER_MEGAPIXEL) / 1e6);

// send(worker): gửi dữ liệu, được phép ném lỗi. Trả { status, data }. Luôn gỡ hẹn giờ và các hàm nghe.
// Kết quả khác DONE nghĩa là worker có thể còn đang bận: nơi gọi phải terminate.
export function runWorkerJob(worker, { send, timeoutMs, signal }) {
  return new Promise((resolve) => {
    let timer = null;
    const finish = (status, data = null) => {
      clearTimeout(timer);
      worker.onmessage = null;
      worker.onerror = null;
      worker.onmessageerror = null;
      signal?.removeEventListener("abort", onAbort);
      resolve({ status, data });
    };
    const onAbort = () => finish(WORKER_RESULT.ABORTED);
    if (signal?.aborted) {
      finish(WORKER_RESULT.ABORTED);
      return;
    }
    signal?.addEventListener("abort", onAbort);
    timer = setTimeout(() => finish(WORKER_RESULT.FAILED), timeoutMs);
    worker.onmessage = ({ data }) => finish(WORKER_RESULT.DONE, data);
    worker.onerror = () => finish(WORKER_RESULT.FAILED);
    worker.onmessageerror = () => finish(WORKER_RESULT.FAILED);
    try {
      send?.(worker);
    } catch {
      finish(WORKER_RESULT.FAILED);
    }
  });
}
