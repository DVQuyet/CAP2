import test from "node:test";
import assert from "node:assert/strict";
import { fromDateKey, toDateKey } from "../src/features/calendar/model/dateKey.js";

test("đọc khóa ngày thành nửa đêm địa phương, không trôi ngày ở biên năm", () => {
  const date = fromDateKey("2026-01-01");
  assert.deepEqual([date.getFullYear(), date.getMonth(), date.getDate(), date.getHours()], [2026, 0, 1, 0]);
  assert.equal(toDateKey(date), "2026-01-01");
});

test("ngày nhuận hợp lệ và dữ liệu Việt Nam cùng tạo một khóa", () => {
  const leap = fromDateKey("2024-02-29");
  assert.deepEqual(leap, new Date(2024, 1, 29));
  assert.equal(toDateKey(fromDateKey("29/02/2024")), "2024-02-29");
});

test("không cuộn ngày sai sang tháng tiếp theo hoặc tự thay bằng hôm nay", () => {
  for (const value of ["2023-02-29", "2024-04-31", "2024-13-01", null, ""]) {
    assert.equal(fromDateKey(value), null, String(value));
  }
  assert.equal(toDateKey(null), "");
});

test("bỏ phần giờ địa phương và thêm số 0 cho ngày tháng một chữ số", () => {
  const key = toDateKey(new Date(2026, 2, 5, 23, 59, 59));
  assert.equal(key, "2026-03-05");
  assert.deepEqual(fromDateKey(key), new Date(2026, 2, 5));
});
