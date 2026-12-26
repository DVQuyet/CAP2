// Đăng bài xong form tự đóng sau 700 ms: không được đóng hay xóa form người dùng vừa mở lại.
import test from "node:test";
import assert from "node:assert/strict";
import { deferred, mount, settle, stubModule } from "./helpers.reactHarness.js";

let reply;
stubModule("react-router-dom", { useSearchParams: () => [new URLSearchParams(), () => {}] });
stubModule("api/memberService.js", { submitMaterial: () => { reply = deferred(); return reply.promise; } });
const { default: usePostComposer } = await import("../src/features/posts/hooks/usePostComposer.js");

globalThis.window ??= { setTimeout: (...args) => setTimeout(...args) };
const t = (key) => key;

function submitPost(refreshHead = async () => {}) {
  const view = mount(() => usePostComposer(t, refreshHead, () => {}));
  view.result.openAddModal("story");
  view.result.changeFormField("description", "Giỗ tổ");
  view.result.changeFormField("content", "Mời cả họ");
  view.result.handleSubmitPost({ preventDefault() {} });
  return view;
}

test("để yên thì form tự đóng", async (c) => {
  c.mock.timers.enable({ apis: ["setTimeout"] });
  const view = submitPost();
  reply.resolve({});
  await settle();
  assert.equal(view.result.formNotice, "posts.messages.postSuccess");
  c.mock.timers.tick(700);
  assert.equal(view.result.showAddModal, false);
});

test("tự đóng rồi mở lại trong 700 ms: form mới không bị đóng", async (c) => {
  c.mock.timers.enable({ apis: ["setTimeout"] });
  const view = submitPost();
  reply.resolve({});
  await settle();
  view.result.closeAddModal();
  view.result.openAddModal("story");
  c.mock.timers.tick(1000);
  assert.equal(view.result.showAddModal, true);
});

test("mở lại và gõ bài khác trong lúc bài trước còn đang gửi: chữ mới giữ nguyên, form không bị đóng", async (c) => {
  c.mock.timers.enable({ apis: ["setTimeout"] });
  const view = submitPost();
  view.result.closeAddModal();
  view.result.openAddModal("story");
  view.result.changeFormField("content", "Bài thứ hai");
  reply.resolve({});
  await settle();
  c.mock.timers.tick(1000);
  assert.equal(view.result.showAddModal, true);
  assert.equal(view.result.form.content, "Bài thứ hai");
  assert.equal(view.result.formNotice, "");
});

test("mở lại form còn nguyên bài đang gửi: gửi xong thì form trống để không đăng hai lần", async () => {
  const view = submitPost();
  view.result.closeAddModal();
  view.result.openAddModal("story");
  reply.resolve({});
  await settle();
  assert.equal(view.result.form.content, "");
  assert.equal(view.result.showAddModal, true);
});
