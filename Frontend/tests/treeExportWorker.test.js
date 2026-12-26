// Worker nén ảnh hỏng kiểu gì thì lượt xuất vẫn kết thúc và không bỏ sót worker, bitmap.
import test from "node:test";
import assert from "node:assert/strict";
import { WORKER_RESULT, encodeTimeoutMs, runWorkerJob } from "../src/features/tree/model/export/workerJob.js";
import { createImageEncoder } from "../src/features/tree/utils/tree-editor/treeExportEncoder.js";

// behaviour(worker, message): việc worker giả làm khi nhận dữ liệu.
function fakeWorker(behaviour = () => {}, { ready = true } = {}) {
  const worker = { terminated: 0, terminate() { this.terminated += 1; }, postMessage(message) { behaviour(worker, message); } };
  if (ready) setTimeout(() => worker.onmessage?.({ data: "ready" }), 1);
  return worker;
}

function fakeCanvas() {
  const canvas = {
    width: 100, height: 100, bitmaps: [],
    transferToImageBitmap() {
      const bitmap = { closed: 0, close() { this.closed += 1; } };
      canvas.bitmaps.push(bitmap);
      return bitmap;
    },
    convertToBlob: async ({ type }) => `page:${type}`,
  };
  return canvas;
}

const reply = (data) => (worker) => setTimeout(() => worker.onmessage?.({ data }), 1);
const job = (worker, extra) => runWorkerJob(worker, { timeoutMs: 20, send: (target) => target.postMessage({}), ...extra });

test("a silent, broken or refusing worker ends the job instead of waiting forever", async () => {
  assert.deepEqual(await job(fakeWorker(reply("ok"), { ready: false })), { status: WORKER_RESULT.DONE, data: "ok" });
  const silent = fakeWorker(() => {}, { ready: false });
  assert.equal((await job(silent)).status, WORKER_RESULT.FAILED);
  assert.deepEqual([silent.onmessage, silent.onerror, silent.onmessageerror], [null, null, null]);
  assert.equal((await job(fakeWorker((worker) => setTimeout(() => worker.onerror?.({}), 1), { ready: false }))).status, WORKER_RESULT.FAILED);
  assert.equal((await job(fakeWorker(() => { throw new Error("DataCloneError"); }, { ready: false }))).status, WORKER_RESULT.FAILED);
});

test("cancelling ends the job at once", async () => {
  const controller = new AbortController();
  const pending = job(fakeWorker(() => {}, { ready: false }), { timeoutMs: 60000, signal: controller.signal });
  controller.abort();
  assert.equal((await pending).status, WORKER_RESULT.ABORTED);
  assert.equal((await job(fakeWorker(), { signal: controller.signal })).status, WORKER_RESULT.ABORTED);
});

test("time limit grows with the picture", () => {
  assert.ok(encodeTimeoutMs(1000, 1000) >= 15000);
  assert.ok(encodeTimeoutMs(16384, 9000) > encodeTimeoutMs(4000, 4000) * 3);
  assert.ok(encodeTimeoutMs(16384, 9000) < 5 * 60000);
});

test("encoder uses one worker for many pictures and stops it at the end", async () => {
  let started = 0;
  const worker = fakeWorker((self, { kind }) => reply(`worker:${kind}`)(self));
  const encoder = createImageEncoder({ startWorker: () => { started += 1; return worker; } });
  assert.deepEqual(await encoder.encode(fakeCanvas(), "png"), { kind: "png", blob: "worker:png" });
  assert.deepEqual(await encoder.encode(fakeCanvas(), "flate"), { kind: "flate", blob: "worker:flate" });
  encoder.close();
  assert.deepEqual([started, worker.terminated], [1, 1]);
});

test("encoder drops a worker that refuses data, frees the bitmap and carries on without it", async () => {
  const worker = fakeWorker(() => { throw new Error("DataCloneError"); });
  const encoder = createImageEncoder({ startWorker: () => worker });
  const canvas = fakeCanvas();
  assert.deepEqual(await encoder.encode(canvas, "flate"), { kind: "flate", blob: null, redraw: true });
  assert.equal(worker.terminated, 1);
  assert.equal(canvas.bitmaps[0].closed, 1);
  // Vẽ lại rồi gọi lần nữa: nén trên trang, không tạo worker mới. Trên trang không nén được flate nên đổi sang JPEG.
  assert.deepEqual(await encoder.encode(canvas, "flate"), { kind: "jpeg", blob: "page:image/jpeg" });
  assert.equal(canvas.bitmaps.length, 1);
  encoder.close();
  assert.equal(worker.terminated, 1);
});

test("encoder works when workers cannot start, and cancelling stops the worker", async () => {
  const blocked = createImageEncoder({ startWorker: () => { throw new Error("csp"); } });
  assert.deepEqual(await blocked.encode(fakeCanvas(), "png"), { kind: "png", blob: "page:image/png" });

  const controller = new AbortController();
  const worker = fakeWorker();
  const canvas = fakeCanvas();
  const encoder = createImageEncoder({ startWorker: () => worker, signal: controller.signal });
  const pending = encoder.encode(canvas, "png");
  setTimeout(() => controller.abort(), 20);
  await assert.rejects(pending, { exportCode: "cancelled" });
  assert.equal(worker.terminated, 1);
  assert.equal(canvas.bitmaps[0].closed, 1);
});
