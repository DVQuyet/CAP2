import test from "node:test";
import assert from "node:assert/strict";
import { taskGroups } from "../src/features/events-tasks/model/taskGroups.js";

const tasks = [
  { id: 1, task_id: 42, event_id: 3 },
  { id: 2, task_id: 30008, event_id: null },
  { id: 4, task_id: 30008, event_id: null },
];

test("việc không gắn sự kiện hiện cả khi danh sách còn sự kiện khác", () => {
  assert.deepEqual(taskGroups(tasks, null), { unlinked: tasks.slice(1), assignments: [] });
});

test("link mở các phân công của đúng việc, không nhầm mã phân công", () => {
  assert.deepEqual(taskGroups(tasks, "30008").assignments, tasks.slice(1));
  assert.deepEqual(taskGroups(tasks, "2").assignments, []);
  assert.deepEqual(taskGroups(tasks, "42").assignments, [tasks[0]]);
});

test("sự kiện bị xóa thì việc chuyển nhóm và liên kết cũ vẫn mở được", () => {
  const afterDelete = { ...tasks[0], event_id: null };
  assert.deepEqual(taskGroups([afterDelete], "42"), { unlinked: [afterDelete], assignments: [afterDelete] });
});
