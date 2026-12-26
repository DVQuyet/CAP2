// Quay video kỉ niệm: đặt mức nén và tự dừng trước khi vượt giới hạn tải lên.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, settle, stubModule } from "./helpers.reactHarness.js";
import { fitsNextChunk, RECORDING_OPTIONS } from "../src/features/time-capsule/model/recordingLimit.js";

const MB = 1024 * 1024;
stubModule("api/mediaUpload.js", { loadUploadLimits: async () => ({ video: 6 * MB, file: 6 * MB }) });
const { default: useMemoryCapture } = await import("../src/features/time-capsule/hooks/useMemoryCapture.js");

test("mức nén cho phép quay ít nhất 30 giây trong giới hạn 5,9 MB", () => {
  const bytesPerSecond = (RECORDING_OPTIONS.videoBitsPerSecond + RECORDING_OPTIONS.audioBitsPerSecond) / 8;
  assert.ok(5.9 * MB / bytesPerSecond >= 30);
});

test("dừng khi đoạn kế tiếp (và phần đuôi lúc dừng) có thể vượt giới hạn; chưa biết giới hạn thì không dừng", () => {
  assert.equal(fitsNextChunk({ total: 100, largest: 10 }, 200), true);
  assert.equal(fitsNextChunk({ total: 175, largest: 10 }, 200), false);
  assert.equal(fitsNextChunk({ total: 1e9, largest: 1e6 }, Infinity), true);
});

test("đang quay thì tự dừng trước giới hạn, giữ đoạn đã quay và báo lý do", async () => {
  let recorder;
  globalThis.window = { setInterval: () => 1, clearInterval() {}, MediaRecorder: true };
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  URL.createObjectURL = () => "blob:1";
  URL.revokeObjectURL = () => {};
  const stream = { getTracks: () => [{ stop() {} }] };
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { mediaDevices: { getUserMedia: async () => stream } } });
  globalThis.MediaRecorder = class {
    constructor(_stream, options) { this.options = options; this.mimeType = "video/webm"; this.state = "inactive"; recorder = this; }
    start() { this.state = "recording"; }
    stop() { this.state = "inactive"; queueMicrotask(() => this.onstop()); }
  };
  const t = (key) => key;
  const view = mount(() => useMemoryCapture(t, () => {}, null, async () => true));
  await view.result.openCamera("video");
  view.result.startVideoRecording();
  await settle();
  assert.equal(recorder.options.videoBitsPerSecond, RECORDING_OPTIONS.videoBitsPerSecond);
  let seconds = 0;
  while (recorder.state === "recording" && seconds < 100) {
    recorder.ondataavailable({ data: new Blob([new Uint8Array(500 * 1024)]) });
    seconds += 1;
  }
  await settle();
  assert.equal(recorder.state, "inactive");
  assert.ok(view.result.pendingVideo.blob.size < 6 * MB);
  assert.ok(view.result.pendingVideo.blob.size > 4 * MB);
  assert.equal(view.result.autoStopped, true);
});
