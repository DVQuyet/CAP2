// Trang chính của thành viên: tải nền không thay khung chat khi đang gửi; lưu nhắc việc không xóa chữ gõ thêm.
import test from "node:test";
import assert from "node:assert/strict";
import { deferred, memoryStorage, mount, settle, stubModule, translate } from "./helpers.reactHarness.js";

globalThis.localStorage = memoryStorage();
globalThis.window = { setInterval: () => 1, clearInterval() {} };
globalThis.document = { addEventListener() {}, removeEventListener() {} };
const chats = [];
let sent;
let saved;
stubModule("services/socket.js", { getSocket: () => ({ on() {}, off() {} }) });
stubModule("api/memberService.js", {
  getMemberDashboard: async () => ({ profile: {} }), getGeneralPosts: async () => ({ posts: [] }),
  getMemberChat: () => { const call = deferred(); chats.push(call); return call.promise; },
  sendMemberChat: () => { sent = deferred(); return sent.promise; },
  createMemberReminder: () => { saved = deferred(); return saved.promise; },
  updateMemberTaskStatus: async () => ({}),
});
const { default: useMemberDashboard } = await import("../src/features/member/hooks/useMemberDashboard.js");

const line = (content, sender_type = "user") => ({ content, sender_type });
const texts = (page) => page.result.chat.map((entry) => entry.text);
const later = () => new Promise((resolve) => { setTimeout(resolve, 5); });

async function openPage() {
  chats.length = 0;
  const page = mount(() => useMemberDashboard(translate));
  await settle();
  chats[0].resolve({ messages: [line("Cũ")] });
  await settle();
  return page;
}

test("đang gửi tin: tải nền xong trong lúc đó hoặc về sau đều không làm mất tin vừa gửi", async () => {
  const page = await openPage();
  await later();
  page.result.loadDashboard(); // tải nền 1: xong khi đang gửi
  await settle();
  page.result.setChatInput("Mới");
  page.result.handleSendChat();
  chats[1].resolve({ messages: [line("Cũ")] });
  await settle();
  assert.deepEqual(texts(page), ["Cũ", "Mới"]);

  page.result.loadDashboard(); // tải nền 2: hỏi trước khi gửi xong, trả lời sau
  await settle();
  await later();
  sent.resolve({});
  await settle();
  chats[3].resolve({ messages: [line("Cũ"), line("Mới"), line("Trả lời", "ai")] });
  await settle();
  chats[2].resolve({ messages: [line("Cũ")] });
  await settle();
  assert.deepEqual(texts(page), ["Cũ", "Mới", "Trả lời"]);

  await later();
  page.result.loadDashboard();
  await settle();
  chats[4].resolve({ messages: [line("Tin sau")] });
  await settle();
  assert.deepEqual(texts(page), ["Tin sau"], "tải nền bình thường vẫn cập nhật khung chat");
});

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
