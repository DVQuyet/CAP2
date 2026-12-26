import test from "node:test";
import assert from "node:assert/strict";

// Đặt múi giờ trước khi tạo Date đầu tiên; node --test chạy mỗi file trong tiến trình riêng.
process.env.TZ = "Asia/Ho_Chi_Minh";
const { todayIsoDate } = await import("../src/shared/utils/dateFormat.js");

test("0h-7h giờ Việt Nam vẫn là ngày hôm nay, không lùi về ngày UTC", () => {
  const early = new Date("2026-12-25T18:30:00.000Z"); // 01:30 ngày 26/12 ở Việt Nam
  assert.equal(early.toISOString().slice(0, 10), "2026-12-25");
  assert.equal(todayIsoDate(early), "2026-12-26");
});

test("đệm số 0 và đúng ở ranh giới ngày, năm", () => {
  assert.equal(todayIsoDate(new Date(2026, 0, 5, 0, 0)), "2026-01-05");
  assert.equal(todayIsoDate(new Date(2026, 11, 31, 23, 59)), "2026-12-31");
  assert.match(todayIsoDate(), /^\d{4}-\d{2}-\d{2}$/);
});
