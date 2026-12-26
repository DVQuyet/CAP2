import test from "node:test";
import assert from "node:assert/strict";
import {
  formatDateTime, formatDateTimeVN, formatDateVN, isIsoDate, isVietnamDate,
  normalizeDateInput, parseDateParts, vietnamDateToIso,
} from "../src/shared/utils/dateFormat.js";

test("nhập dần chỉ thêm dấu phân cách khi sang phần kế tiếp và giới hạn tám chữ số", () => {
  assert.equal(normalizeDateInput(""), "");
  assert.equal(normalizeDateInput("29"), "29");
  assert.equal(normalizeDateInput("290"), "29/0");
  assert.equal(normalizeDateInput("29-02"), "29/02");
  assert.equal(normalizeDateInput("29.02.2024 123"), "29/02/2024");
});

test("đúng khuôn dạng nhưng ngày không tồn tại vẫn bị từ chối", () => {
  assert.equal(isIsoDate("2023-02-29"), true);
  assert.equal(isVietnamDate("29/02/2023"), true);
  assert.equal(parseDateParts("29/02/2023"), null);
  assert.equal(vietnamDateToIso("2023-02-29"), null);
  assert.equal(vietnamDateToIso("29/02/2024"), "2024-02-29");
  assert.equal(formatDateVN("2024-02-29"), "29/02/2024");
});

test("định dạng ngày giờ đổi thứ tự ngày tháng theo ngôn ngữ, giữ giờ địa phương", () => {
  const local = new Date(2026, 1, 17, 8, 5);
  assert.equal(formatDateTimeVN(local), "17/02/2026 08:05");
  assert.equal(formatDateTime(local, { language: "vi" }), "17/02/2026 08:05");
  assert.equal(formatDateTime(local, { language: "en" }), "02/17/2026 08:05");
  assert.equal(formatDateTime(null), "");
});
