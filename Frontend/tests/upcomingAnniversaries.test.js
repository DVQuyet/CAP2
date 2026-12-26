import test from "node:test";
import assert from "node:assert/strict";
import { pickUpcoming, upcomingRange, vietnamToday } from "../src/features/member/model/upcomingAnniversaries.js";

test("khoảng ngày hỏi lịch là 30 ngày kể từ hôm nay, qua được cuối tháng và cuối năm", () => {
  assert.deepEqual(upcomingRange("2026-12-26"), { from: "2026-12-26", to: "2027-01-25" });
  assert.deepEqual(upcomingRange("2028-02-20", 10), { from: "2028-02-20", to: "2028-03-01" });
});

test("hôm nay là ngày ở Việt Nam dù thiết bị đang ở múi giờ khác", () => {
  assert.equal(vietnamToday(new Date("2026-12-26T16:59:59Z")), "2026-12-26");
  assert.equal(vietnamToday(new Date("2026-12-26T17:00:00Z")), "2026-12-27");
});

test("chỉ lấy giỗ và sinh nhật từ hôm nay trở đi, gần nhất trước, kèm số ngày còn lại", () => {
  const items = pickUpcoming([
    { id: "a", type: "birthday", title: "Sinh nhật Trần Thị Mai", date: "2026-12-30" },
    { id: "b", type: "death_anniversary", title: "Ngày giỗ Trần Văn Tổ", date: "2026-12-26", anniversary_lunar_date: "18/11/2026" },
    { id: "c", type: "meeting", title: "Họp họ", date: "2026-12-27" },
    { id: "d", type: "birthday", title: "Sinh nhật đã qua", date: "2026-12-25" },
    { id: "e", type: "death_anniversary", title: "Ngày giỗ Trần Văn An", date: "2026-12-30T00:00:00.000Z", anniversary_lunar_date: "hỏng" },
    { type: "birthday", title: "", date: "2026-12-28" },
    { type: "birthday", title: "Thiếu ngày" },
  ], "2026-12-26");

  assert.deepEqual(items.map((item) => [item.id, item.daysLeft, item.lunar]), [
    ["b", 0, "18/11"],
    ["e", 4, ""],
    ["a", 4, ""],
  ]);
});

test("giới hạn số mục và chịu được dữ liệu rỗng", () => {
  const many = Array.from({ length: 10 }, (_, index) => ({ id: index, type: "birthday", title: `Sinh nhật ${index}`, date: "2026-12-27" }));
  assert.equal(pickUpcoming(many, "2026-12-26").length, 6);
  assert.equal(pickUpcoming(many, "2026-12-26", 3).length, 3);
  assert.deepEqual(pickUpcoming(null, "2026-12-26"), []);
  assert.deepEqual(pickUpcoming(many, ""), []);
});
