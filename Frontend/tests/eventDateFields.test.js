import test from "node:test";
import assert from "node:assert/strict";
import { getEventStartDate, getEventEndDate, toDateInput } from "../src/features/events-tasks/model/taskView.js";

const dates = (event) => [getEventStartDate(event), getEventEndDate(event)];

test("khoảng nhiều ngày ưu tiên cặp ngày mới hơn hai tên trường cũ", () => {
  const event = { start_date: "2024-02-29", end_date: "2024-03-01", event_date: "2024-02-20", date: "2024-02-01" };
  assert.deepEqual(dates(event), ["2024-02-29", "2024-03-01"]);
});

test("ngày kết thúc trống lấy đúng ngày bắt đầu đã chọn theo thứ tự ưu tiên", () => {
  const legacy = { event_date: "2024-02-29", date: "2024-03-01" };
  assert.deepEqual(dates({ ...legacy, end_date: "", start_date: null }), ["2024-02-29", "2024-02-29"]);
  assert.deepEqual(dates({ date: legacy.date }), ["2024-03-01", "2024-03-01"]);
  assert.deepEqual(dates({ ...legacy, start_date: "2024-02-20" }), ["2024-02-20", "2024-02-20"]);
});

test("không tự sinh ngày bắt đầu khi chỉ có ngày kết thúc", () => {
  assert.deepEqual(dates({ end_date: "2024-03-01" }), ["", "2024-03-01"]);
  assert.deepEqual(dates(null), ["", ""]);
});

test("đưa ngày nhuận vào ô nhập theo thứ tự ngày tháng năm, để trống khi thiếu", () => {
  assert.equal(toDateInput("2024-02-29"), "29/02/2024");
  assert.equal(toDateInput(null), "");
});
