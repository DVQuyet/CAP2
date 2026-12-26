import test from "node:test";
import assert from "node:assert/strict";
import {
  eventStatusClass, eventStatusLabel, filterEvents, filterMembers, findEvent, findLinkedTask,
  formatDate, formatEventRange, fullName, summarizeTasks, tasksForEvent,
} from "../src/features/events-tasks/model/taskView.js";

test("tìm sự kiện theo tên, mô tả hoặc dòng họ, giữ dấu và thứ tự ban đầu", () => {
  const events = [
    { id: 7, title: "Giỗ tổ" },
    { id: 2, description: "Chuẩn bị giỗ" },
    { id: 6, clan_name: "Họ Trần" },
  ];
  assert.equal(filterEvents(events, "  "), events);
  assert.deepEqual(filterEvents(events, " GIỖ "), events.slice(0, 2));
  assert.deepEqual(filterEvents(events, "trần"), [events[2]]);
  assert.deepEqual(filterEvents(events, "gio"), events.slice(0, 2));
  assert.deepEqual(filterEvents(events, "ho tran"), [events[2]]);
  assert.deepEqual(filterEvents(events, "khong co"), []);
  assert.equal(findEvent(events, "2"), events[1]);
  assert.equal(findEvent(events, "3"), null);
});

test("tìm thành viên theo tên hiển thị hoặc mã tài khoản", () => {
  const members = [
    { account_id: 45, surname: "Nguyễn", first_name: "An" },
    { account_id: 28, member_name: "Hà", display_name: "An" },
    { account_id: 39, account_email: "thu@example.org" },
  ];
  assert.equal(fullName(members[0]), "Nguyễn An");
  assert.equal(fullName(members[1]), "Hà");
  assert.equal(fullName(members[2]), "thu@example.org");
  assert.equal(filterMembers(members, ""), members);
  assert.deepEqual(filterMembers(members, " AN "), [members[0]]);
  assert.deepEqual(filterMembers(members, "28"), [members[1]]);
  const dinh = { account_id: 51, surname: "Đinh", first_name: "Hòa" };
  assert.deepEqual(filterMembers([...members, dinh], "dinh"), [dinh]);
  assert.deepEqual(filterMembers([...members, dinh], "Đinh hoa"), [dinh]);
  assert.deepEqual(filterMembers(members, "nguyen"), [members[0]]);
});

test("mã nhiệm vụ trên liên kết ưu tiên task_id, bộ lọc chấp nhận mã sự kiện dạng chuỗi", () => {
  const tasks = [
    { id: 1, task_id: 42, event_id: 3, status: "completed" },
    { id: 2, event_id: "3", status: "in_progress" },
    { id: 4, status: "assigned" },
  ];
  assert.equal(findLinkedTask(tasks, "42"), tasks[0]);
  assert.equal(findLinkedTask(tasks, "1"), undefined);
  assert.equal(findLinkedTask(tasks, "2"), tasks[1]);
  assert.equal(findLinkedTask(tasks, ""), null);
  assert.equal(tasksForEvent(tasks, ""), tasks);
  assert.deepEqual(tasksForEvent(tasks, "3"), tasks.slice(0, 2));
  assert.deepEqual(summarizeTasks(tasks), { total: 3, open: 2, inProgress: 1, completed: 1 });
});

test("khoảng ngày hỗ trợ trường ngày cũ, ngày đơn và khóa dịch khi trống", () => {
  const translate = (key) => "[" + key + "]";
  assert.equal(formatDate(null, false, translate), "[eventsTasks.placeholders.notSet]");
  assert.equal(formatEventRange({}, translate), "[eventsTasks.placeholders.noTime]");
  assert.equal(formatEventRange({ date: "2026-01-03" }), "03/01/2026");
  assert.equal(formatEventRange({ event_date: "2026-01-03", end_date: "2026-01-05" }), "03/01/2026 - 05/01/2026");
  for (const [status, label] of [["ongoing", "ongoing"], ["ended", "ended"], [undefined, "upcoming"]]) {
    assert.equal(eventStatusClass(status), "is-" + label);
    assert.equal(eventStatusLabel(status, translate), "[eventsTasks.status." + label + "]");
  }
});
