import test from "node:test";
import assert from "node:assert/strict";
import { deferred, mount, settle, stubModule } from "./helpers.reactHarness.js";

const i18n = { language: "vi" };
const api = { fetchPublicLanding() {} };
stubModule("react-i18next", { useTranslation: () => ({ i18n }) });
stubModule("api/landingService.js", api);
const { default: useLandingContent, clearLandingCache } =
  await import("../src/features/public/landing/useLandingContent.js");

function setup(t, load) {
  t.mock.timers.enable({ apis: ["Date"], now: 1000 });
  i18n.language = "vi";
  clearLandingCache();
  t.after(clearLandingCache);
  return t.mock.method(api, "fetchPublicLanding", load);
}

test("hai mục tải đồng thời dùng chung yêu cầu, gỡ một mục không hủy mục còn lại", async t => {
  const pending = deferred();
  const fetch = setup(t, () => pending.promise);
  const first = mount(useLandingContent);
  const second = mount(useLandingContent);
  first.unmount();
  pending.resolve({ title: "Gia phả" });
  await settle();
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(first.lateUpdates, 0);
  assert.deepEqual(second.result, { loaded: true, content: { title: "Gia phả" } });
  second.unmount();
});

test("bản tiếng Việt về sau không thay thế bản tiếng Anh đang mở", async t => {
  const pending = deferred();
  const fetch = setup(t, async lang => lang === "vi" ? pending.promise : "Welcome");
  const view = mount(useLandingContent);
  i18n.language = "en-US";
  view.rerender();
  await settle();
  pending.resolve("Xin chào");
  await settle();
  assert.equal(view.result.content, "Welcome");
  i18n.language = "vi";
  view.rerender();
  assert.equal(view.result.content, "Xin chào");
  assert.deepEqual(fetch.mock.calls.map(c => c.arguments), [["vi"], ["en"]]);
  view.unmount();
});

test("nội dung null cũng được lưu, đúng 5 phút phải tải lại", async t => {
  const fetch = setup(t, async () => null);
  const first = mount(useLandingContent);
  await settle();
  first.unmount();
  t.mock.timers.tick(299999);
  const cached = mount(useLandingContent);
  assert.deepEqual(cached.result, { loaded: true, content: null });
  cached.unmount();
  t.mock.timers.tick(1);
  const next = mount(useLandingContent);
  assert.equal(next.result.loaded, false);
  await settle();
  assert.equal(next.result.loaded, true);
  assert.equal(fetch.mock.callCount(), 2);
  next.unmount();
});
