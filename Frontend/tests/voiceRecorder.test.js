import test from "node:test";
import assert from "node:assert/strict";
import { find, mount, settle, stubModule } from "./helpers.reactHarness.js";

const calls = [];
let recording = { status: "processing" };
stubModule("api/voiceService.js", {
  uploadVoiceRecording: async () => { calls.push("upload"); return { recording: { id: 5 } }; },
  getVoiceRecording: async () => { calls.push("poll"); return { recording }; },
});
let failRecorder = false;
class FakeRecorder {
  static isTypeSupported() { return true; }
  constructor() { if (failRecorder) throw new Error("NotSupportedError"); this.state = "inactive"; this.mimeType = "audio/webm"; }
  start() { this.state = "recording"; }
  stop() { this.state = "inactive"; this.ondataavailable({ data: new Blob(["âm thanh"]) }); this.onstop(); }
}
globalThis.window = { MediaRecorder: FakeRecorder };
globalThis.MediaRecorder = FakeRecorder;
let track;
Object.defineProperty(globalThis, "navigator", { configurable: true, value: { mediaDevices: { getUserMedia: async () => {
  track = { stopped: false, stop() { this.stopped = true; } };
  return { getTracks: () => [track] };
} } } });
const { default: VoiceRecorder } = await import("../src/features/voice/components/VoiceRecorder.jsx");

function open() {
  calls.length = 0;
  const transcripts = [];
  const view = mount(() => VoiceRecorder({ onTranscript: (text) => transcripts.push(text) }));
  const press = async () => { find(view.result, (node) => node.type === "button").props.onClick(); await settle(); };
  return { view, transcripts, press };
}

test("không tạo được MediaRecorder thì tắt micro ngay", async () => {
  failRecorder = true;
  const { view, press } = open();
  await press();
  failRecorder = false;
  assert.equal(track.stopped, true);
  view.unmount();
});

test("rời trang khi đang chờ chuyển giọng nói thì thôi hỏi máy chủ và không trả lời thoại", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const { view, transcripts, press } = open();
  await press();
  await press();
  assert.deepEqual(calls, ["upload", "poll"]);
  recording = { status: "completed", transcript: "Giỗ tổ" };
  view.unmount();
  t.mock.timers.tick(2500);
  await settle();
  assert.deepEqual(calls, ["upload", "poll"]);
  assert.deepEqual(transcripts, []);
  assert.equal(view.lateUpdates, 0);
});

test("rời trang khi đang ghi thì bỏ bản ghi dở, không tải lên", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  let recorder;
  const start = FakeRecorder.prototype.start;
  t.mock.method(FakeRecorder.prototype, "start", function () { recorder = this; start.call(this); });
  const { view, transcripts, press } = open();
  await press();
  view.unmount();
  assert.equal(track.stopped, true);
  recorder.stop(); // trình duyệt tự phát sự kiện stop khi micro tắt
  await settle();
  assert.deepEqual([calls, transcripts], [[], []]);
});

test("ở lại trang thì vẫn nhận lời thoại", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  recording = { status: "processing" };
  const { transcripts, press } = open();
  await press();
  await press();
  recording = { status: "completed", transcript: "Giỗ tổ" };
  t.mock.timers.tick(2500);
  await settle();
  assert.deepEqual(transcripts, ["Giỗ tổ"]);
});
