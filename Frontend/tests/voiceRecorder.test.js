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
