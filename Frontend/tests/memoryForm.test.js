// Form kỉ niệm: thông báo sau khi gửi, giờ hẹn theo múi giờ của người gửi.
import test from "node:test";
import assert from "node:assert/strict";
import { mount, settle, stubModule } from "./helpers.reactHarness.js";

process.env.TZ = "America/Los_Angeles";
const sent = [];
stubModule("services/api.js", { apiRequest: async (path, options) => { sent.push(JSON.parse(options.body)); return { message: "Đã gửi, chờ duyệt" }; } });
stubModule("api/mediaUpload.js", { uploadImage: async () => ({}), loadUploadLimits: async () => null });
stubModule("api/memberService.js", { uploadImage: async () => ({}) });
stubModule("shared/utils/toast.js", { notify() {} });
const { default: useMemoryForm } = await import("../src/features/time-capsule/hooks/useMemoryForm.js");

function setup() {
  const seen = { message: "", error: "", reloads: 0 };
  const page = {
    setMessage: (value) => { seen.message = value; }, setError: (value) => { seen.error = value; },
    loadMemories: () => { seen.reloads += 1; },
  };
  const t = (key) => key;
  return { seen, view: mount(() => useMemoryForm(t, page)) };
}

test("gửi xong: form trống nhưng lời báo thành công vẫn còn", async () => {
  const { seen, view } = setup();
  view.result.updateField("title", "Tết 1990");
  view.result.handleSubmit({ preventDefault() {} });
  await settle();
  assert.equal(view.result.form.title, "");
  assert.equal(seen.message, "Đã gửi, chờ duyệt");
  assert.equal(seen.reloads, 1);
});

test("giờ hẹn gõ ở máy đặt múi giờ khác Việt Nam gửi đúng thời điểm đã gõ", async () => {
  const { view } = setup();
  view.result.updateField("title", "Hẹn giờ");
  view.result.updateField("scheduled_publish_at", "2026-12-28T09:00");
  view.result.handleSubmit({ preventDefault() {} });
  await settle();
  assert.equal(sent.at(-1).scheduled_publish_at, "2026-12-28T17:00:00.000Z"); // 9 giờ sáng ở Los Angeles (UTC-8)
});

test("không hẹn giờ thì gửi trống", () => {
  assert.equal(sent[0].scheduled_publish_at, "");
});
