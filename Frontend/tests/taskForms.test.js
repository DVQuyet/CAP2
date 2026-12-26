import test from "node:test";
import assert from "node:assert/strict";
import {
  eventFormError, eventPayload, suggestionError, suggestionFields, suggestionMemberIds,
  taskDraft, taskFormError, taskPayload, toEditEventForm,
} from "../src/features/events-tasks/model/taskForms.js";

test("kiểm tra tiêu đề rồi ngày bắt đầu rồi khoảng ngày của sự kiện", () => {
  assert.equal(eventFormError({ title: " " }), "eventsTasks.messages.enterEventTitle");
  assert.equal(eventFormError({ title: "Gặp mặt" }), "eventsTasks.messages.enterStartDate");
  const form = { title: "Gặp mặt", start_date: "01/02/2026" };
  assert.equal(eventFormError({ ...form, end_date: "31/01/2026" }), "eventsTasks.messages.invalidDateRange");
  assert.equal(eventFormError({ ...form, end_date: form.start_date }), null);
  assert.equal(eventFormError(form), null);
});

test("form sửa đọc ngày cũ, dữ liệu lưu giữ cả event_date và start_date", () => {
  const form = toEditEventForm({ title: " Họp ", event_date: "2026-02-07", description: " Đầu năm " });
  assert.deepEqual(form, { title: " Họp ", start_date: "07/02/2026", end_date: "07/02/2026", description: " Đầu năm " });
  assert.deepEqual(toEditEventForm(null), { title: "", start_date: "", end_date: "", description: "" });
  const expected = {
    title: "Họp", description: "Đầu năm", event_date: "2026-02-07", start_date: "2026-02-07", end_date: "2026-02-07",
  };
  assert.deepEqual(eventPayload({ ...form, end_date: "" }, false, "9"), expected);
  assert.deepEqual(eventPayload({ ...form, end_date: "08/02/2026" }, true, "9"), {
    ...expected, end_date: "2026-02-08", clan_id: 9,
  });
});

test("giao việc thủ công kiểm tra sự kiện, thành viên và tiêu đề theo thứ tự", () => {
  const empty = { title: " " };
  assert.equal(taskFormError("", [], empty), "eventsTasks.messages.selectEventFirst");
  assert.equal(taskFormError("10", [], empty), "eventsTasks.messages.selectMemberFirst");
  assert.equal(taskFormError("10", [2], empty), "eventsTasks.messages.enterTaskTitle");
  const form = { title: " Mời khách ", description: " ", due_date: "", member_ids: ["2"], event_id: "1" };
  assert.equal(taskFormError("10", [2], form), null);
  const expected = { title: "Mời khách", description: "", due_date: null, member_ids: [2], event_id: 10 };
  assert.deepEqual(taskPayload(form, "10", [2], false, "4"), expected);
  assert.deepEqual(taskPayload({ ...form, due_date: "09/11/2026" }, "10", [2], true, "4"), {
    ...expected, due_date: "2026-11-09", clan_id: 4,
  });
});

test("gửi gợi ý cần đủ các trường và mã thành viên dương, khóa nút trong lúc gửi", () => {
  const task = {
    selected: true, title: " Hậu cần ", description: " Kê bàn ", due_date: "08/02/2026",
    member_account_ids: ["5", 0, -1, "abc", 8],
  };
  const draft = taskDraft(task);
  assert.deepEqual(draft, { title: "Hậu cần", description: "Kê bàn", dueDate: "08/02/2026" });
  const ids = suggestionMemberIds(task);
  assert.deepEqual(ids, [5, 8]);
  assert.deepEqual(suggestionMemberIds({}), []);
  assert.equal(suggestionError({}, {}, []), "eventsTasks.messages.taskNotSelected");
  assert.equal(suggestionError(task, {}, []), "eventsTasks.messages.enterTaskTitle");
  assert.equal(suggestionError(task, { title: "A" }, []), "eventsTasks.messages.enterDescription");
  assert.equal(suggestionError(task, { ...draft, dueDate: null }, []), "eventsTasks.messages.enterDeadline");
  assert.equal(suggestionError(task, draft, []), "eventsTasks.messages.selectMemberFirst");
  assert.equal(suggestionError(task, draft, ids), null);
  assert.equal(suggestionFields(task, false).canSend, true);
  assert.equal(suggestionFields(task, true).canSend, false);
  assert.equal(suggestionFields({ ...task, title: " " }, false).canSend, false);
});
