import test from "node:test";
import assert from "node:assert/strict";
import {
  convertLunar2Solar, formatLunarDayMonthFromSolar, formatLunarFromSolar,
  formatLunarFullFromSolar, getLunarInfoFromSolar, jdFromDate, jdToDate, parseSolarDate,
} from "../src/shared/utils/lunarCalendar.js";

// Cặp ngày lấy từ Backend/tests/calendar.lunarAnniversary.test.js.
test("gợi ý trên hồ sơ giữ đúng năm âm ở hai phía giao năm", () => {
  assert.equal(formatLunarFromSolar("16/02/2026"), "29/12/2025");
  assert.equal(formatLunarFullFromSolar("2026-02-17"), "01/01/2026");
  assert.equal(formatLunarDayMonthFromSolar("2025-07-04"), "10/06");
  assert.deepEqual(getLunarInfoFromSolar("04/07/2025"), { day: 10, month: 6, year: 2025, leap: 0 });
});

test("tháng 6 nhuận dùng nhãn truyền vào, tháng thường không có nhãn", () => {
  const [day, month, year] = convertLunar2Solar(10, 6, 2025, 1);
  const solar = [day, month, year].map((part) => String(part).padStart(2, "0")).join("/");
  assert.equal(formatLunarFullFromSolar(solar, "leap"), "10/06/2025 leap");
  assert.equal(formatLunarDayMonthFromSolar(solar), "10/06 nhuận");
  assert.equal(formatLunarFullFromSolar("2025-07-04", "leap"), "10/06/2025");
});

test("ngày dương không tồn tại không được tự tràn sang tháng kế tiếp", () => {
  for (const value of ["2023-02-29", "30/02/2026", "", null]) {
    assert.equal(parseSolarDate(value), null);
    assert.equal(getLunarInfoFromSolar(value), null);
    assert.equal(formatLunarFromSolar(value), "");
  }
  assert.equal(parseSolarDate("2024-02-29").day, 29);
});

test("số ngày Julian liên tiếp qua ngày nhuận, đổi ngược giữ thứ tự ngày tháng năm", () => {
  const leap = jdFromDate(29, 2, 2024);
  assert.deepEqual(jdToDate(leap - 1), [28, 2, 2024]);
  assert.deepEqual(jdToDate(leap + 1), [1, 3, 2024]);
});

test("không đổi tháng nhuận không tồn tại thành tháng thường", {
  todo: "convertLunar2Solar bỏ qua cờ nhuận và trả lại ngày 17/02/2026 của tháng thường",
}, () => {
  assert.equal(convertLunar2Solar(1, 1, 2026, 1), null);
});
