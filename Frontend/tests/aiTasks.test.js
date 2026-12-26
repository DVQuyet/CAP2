import test from "node:test";
import assert from "node:assert/strict";
import {
  aiEventForm, appendTranscript, clampAiTaskCount, existingAiTasks, normalizeAiTasks,
} from "../src/features/events-tasks/model/aiTasks.js";

test("số việc AI được làm tròn và giới hạn từ 1 đến 20", () => {
  assert.deepEqual(["", -2, "3.5", 30, "abc"].map(clampAiTaskCount), [1, 1, 4, 20, 5]);
});

test("chuẩn hóa gợi ý theo thứ tự gốc, bỏ tiêu đề trống trước khi giới hạn", () => {
  const items = [
    { title: " " },
    { title: " Kê bàn ", description: " Sân trước ", due_date: "2026-09-03", suggested_role: " Hậu cần " },
    { title: "Mua hoa", event_id: 8, status: "in_progress" },
    { title: "Đón khách" },
  ];
  const makeId = (index) => "id-" + index;
  const tasks = normalizeAiTasks(items, 5, 2, makeId);
  assert.deepEqual(tasks, [
    {
      id: "id-1", selected: true, event_id: 5, member_account_ids: [], title: "Kê bàn",
      description: "Sân trước", due_date: "03/09/2026", suggested_role: "Hậu cần", status: "assigned",
    },
    {
      id: "id-2", selected: true, event_id: 8, member_account_ids: [], title: "Mua hoa",
      description: "", due_date: "", suggested_role: "", status: "in_progress",
    },
  ]);
  assert.deepEqual(normalizeAiTasks(null, null, 2, makeId), []);
  assert.notEqual(tasks[0].member_account_ids, tasks[1].member_account_ids);
});

test("ngày sự kiện AI dùng ngày bắt đầu khi thiếu ngày kết thúc", () => {
  assert.deepEqual(aiEventForm({ title: "Giỗ tổ", event_date: "2026-05-01" }), {
    title: "Giỗ tổ", start_date: "01/05/2026", end_date: "01/05/2026", description: "",
  });
});

test("ngữ cảnh AI giữ việc đã giao trước gợi ý và định dạng hạn khác nhau theo nguồn", () => {
  const assigned = { id: 1, task_id: 3, title: "Kê bàn", description: "", due_date: "2026-09-03", status: "completed" };
  const suggestion = { id: "ai-1", event_id: 9, title: "Mua hoa", description: "", due_date: "04/09/2026" };
  assert.deepEqual(existingAiTasks([assigned], [suggestion], { id: 7 }), [
    { id: 3, event_id: 7, title: "Kê bàn", description: "", due_date: "03/09/2026", status: "completed", source: "assigned" },
    { ...suggestion, due_date: "2026-09-04", status: "assigned", source: "ai_suggestion" },
  ]);
});

test("ghép lời nói chỉ thêm dấu chấm khi câu trước chưa có dấu kết thúc", () => {
  assert.equal(appendTranscript(" ", "Giỗ tổ"), "Giỗ tổ");
  assert.equal(appendTranscript(" Giỗ tổ ", "Mời khách"), "Giỗ tổ. Mời khách");
  assert.equal(appendTranscript("Giỗ tổ…", "Mời khách"), "Giỗ tổ… Mời khách");
});
