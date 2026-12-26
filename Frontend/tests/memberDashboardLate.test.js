// Trang chính của thành viên: lưu nhắc việc không xóa chữ gõ thêm.
import test from "node:test";
import assert from "node:assert/strict";
import { deferred, memoryStorage, mount, settle, stubModule, translate } from "./helpers.reactHarness.js";

globalThis.localStorage = memoryStorage();
globalThis.window = { setInterval: () => 1, clearInterval() {} };
globalThis.document = { addEventListener() {}, removeEventListener() {} };
let saved;
stubModule("services/socket.js", { getSocket: () => ({ on() {}, off() {} }) });
stubModule("api/memberService.js", {
  getMemberDashboard: async () => ({ profile: {} }), getGeneralPosts: async () => ({ posts: [] }),
  createMemberReminder: () => { saved = deferred(); return saved.promise; },
  updateMemberTaskStatus: async () => ({}),
});
const { default: useMemberDashboard } = await import("../src/features/member/hooks/useMemberDashboard.js");

async function openPage() {
  const page = mount(() => useMemberDashboard(translate));
  await settle();
  return page;
}

test("gõ thêm khi đang lưu nhắc việc: phần gõ thêm còn nguyên; không gõ thêm thì form trống", async () => {
  const page = await openPage();
  const reminder = { title: "Giỗ cụ", date: "28/12/2026", note: "" };
  const save = () => page.result.handleCreateReminder({ preventDefault() {} });
  page.result.setReminderForm(reminder);
  save();
  page.result.setReminderForm((form) => ({ ...form, title: "Họp họ" }));
  saved.resolve({});
  await settle();
  assert.equal(page.result.reminderForm.title, "Họp họ");
  save();
  saved.resolve({});
  await settle();
  assert.equal(page.result.reminderForm.title, "");
});
