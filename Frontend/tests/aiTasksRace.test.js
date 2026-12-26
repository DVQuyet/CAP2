// Gợi ý AI về muộn: người dùng đã chuyển sang sự kiện khác thì không được đưa vào sự kiện đang mở.
import test from "node:test";
import assert from "node:assert/strict";
import { deferred, mount, settle, stubModule, translate } from "./helpers.reactHarness.js";

const requests = [];
const assigned = [];
stubModule("api/aiServerService.js", {
  generateEventFormAI: (body) => { const call = { body, ...deferred() }; requests.push(call); return call.promise; },
});
stubModule("api/managerService.js", {
  assignTaskAPI: async () => ({}), deleteAssignedTaskAPI: async () => ({}), updateAssignedTaskAPI: async () => ({}),
  bulkAssignTasksAPI: async (body) => { assigned.push(body); return {}; },
});
stubModule("api/memberService.js", { updateMemberTaskStatus: async () => ({}) });
stubModule("i18n/LanguageContext.jsx", { useLanguage: () => ({ language: "vi" }) });
stubModule("shared/components/confirmContext.js", { useConfirm: () => async () => true });
const { useState } = await import("react");
const { default: useAiTasks } = await import("../src/features/events-tasks/hooks/useAiTasks.js");
const { default: useTaskActions } = await import("../src/features/events-tasks/hooks/useTaskActions.js");

const EVENTS = { 3: { id: 3, title: "Giỗ tổ" }, 4: { id: 4, title: "Họp họ" } };
const reply = (title) => ({ status: "success", event: { title }, manager_tasks: [{ title }] });

function openPage(eventId) {
  requests.length = 0;
  assigned.length = 0;
  const messages = [];
  const forms = [];
  return Object.assign(mount(() => {
    const [selectedEventId, setSelectedEventId] = useState(eventId);
    const [aiTaskSuggestions, setAiTaskSuggestions] = useState([]);
    const options = {
      t: translate, isAdmin: false, clanId: undefined, setError: (text) => text && messages.push(text),
      setMessage: (text) => text && messages.push(text), loadData() {}, setEventForm: (form) => forms.push(form),
      setShowCreateForm() {}, selectedEvent: EVENTS[selectedEventId] || null, selectedEventId: String(selectedEventId),
      selectedTasks: [], aiTaskSuggestions, setAiTaskSuggestions,
    };
    const openEvent = (id) => { setSelectedEventId(id); setAiTaskSuggestions([]); };
    return { ...useTaskActions(options), ...useAiTasks(options), openEvent };
  }), { messages, forms });
}

test("gợi ý của sự kiện 3 về sau khi mở sự kiện 4 thì bỏ; sự kiện 4 xin được gợi ý riêng", async () => {
  const page = openPage(3);
  page.result.requestAiTaskCreate();
  assert.equal(page.result.aiLoading, true);
  page.result.openEvent(4);
  assert.equal(page.result.aiLoading, false, "sự kiện 4 không bị khóa nút vì yêu cầu của sự kiện 3");
  page.result.requestAiTaskCreate();
  requests[0].resolve(reply("Việc của sự kiện 3"));
  await settle();
  assert.deepEqual(page.result.aiTaskSuggestions, []);
  assert.equal(page.result.aiLoading, true, "yêu cầu của sự kiện 4 vẫn đang chạy");
  requests[1].resolve(reply("Việc của sự kiện 4"));
  await settle();
  assert.deepEqual(page.result.aiTaskSuggestions.map((task) => [task.event_id, task.title]), [[4, "Việc của sự kiện 4"]]);
  assert.equal(page.result.aiLoading, false);
});

test("không chuyển sự kiện thì vẫn nhận gợi ý; lỗi của sự kiện cũ không hiện ở sự kiện mới", async () => {
  const page = openPage(3);
  page.result.requestAiTaskCreate();
  requests[0].resolve(reply("Kê bàn"));
  await settle();
  assert.deepEqual(page.result.aiTaskSuggestions.map((task) => task.title), ["Kê bàn"]);
  page.messages.length = 0;
  page.result.requestAiTaskCreate();
  page.result.openEvent(4);
  requests[1].reject(Object.assign(new Error("x"), { status: 500 }));
  await settle();
  assert.deepEqual(page.messages, []);
});

test("bản sự kiện AI soạn từ danh sách không đổ vào sự kiện vừa mở", async () => {
  const page = openPage("");
  page.result.requestAiEventCreate("Giỗ tổ");
  page.result.openEvent(3);
  requests[0].resolve(reply("Giỗ tổ"));
  await settle();
  assert.deepEqual(page.result.aiTaskSuggestions, []);
  assert.deepEqual(page.forms, []);
});

test("gợi ý mang mã sự kiện khác thì không giao vào sự kiện đang mở", async () => {
  const page = openPage(4);
  const task = { id: "ai-1", event_id: 3, title: "Kê bàn", description: "Sân", due_date: "03/09/2026", selected: true, member_account_ids: [9] };
  await page.result.submitSingleAiTaskSuggestion(task);
  assert.deepEqual(assigned, []);
  await page.result.submitSingleAiTaskSuggestion({ ...task, event_id: 4 });
  assert.deepEqual(assigned.map((body) => body.event_id), [4]);
});

test("đóng hộp AI rồi nhập tay: bản AI về muộn không ghi đè; mở lại hộp thì xin được bản mới", async () => {
  const page = openPage("");
  page.result.setShowAiEventModal(true);
  page.result.requestAiEventCreate("Giỗ tổ");
  page.result.setShowAiEventModal(false);
  page.result.setShowAiEventModal(true);
  assert.equal(page.result.aiLoading, false, "hộp mở lại không bị khóa vì yêu cầu đã bỏ");
  page.result.requestAiEventCreate("Họp họ");
  requests[0].resolve(reply("Giỗ tổ"));
  await settle();
  assert.deepEqual(page.forms, []);
  assert.equal(page.result.showAiEventModal, true);
  requests[1].resolve(reply("Họp họ"));
  await settle();
  assert.deepEqual(page.forms.map((form) => form.title), ["Họp họ"]);
  assert.equal(page.result.showAiEventModal, false);
});
