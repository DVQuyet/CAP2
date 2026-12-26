import test from "node:test";
import assert from "node:assert/strict";
import { appendEventPage } from "../src/features/events-tasks/model/eventWindow.js";

const page = {
  scope: "clan:2", events: [{ id: 5 }, { id: 4, title: "Đã sửa" }],
  eventsNextBeforeId: 4, tasks: [{ id: 8 }],
};

test("trang chồng lấn vẫn giữ dữ liệu mới, thứ tự và công việc hiện tại", () => {
  const result = appendEventPage(page, {
    events: [{ id: "4", title: "Cũ" }, { id: 3 }], has_more: true, next_before_id: 3,
  });
  assert.deepEqual(result, { ...page, events: [...page.events, { id: 3 }], eventsNextBeforeId: 3 });
  assert.equal(page.events.length, 2);
  assert.equal(page.eventsNextBeforeId, 4);
});

test("trang cuối xóa con trỏ cũ kể cả khi phản hồi còn id", () => {
  const result = appendEventPage(page, { events: null, has_more: false, next_before_id: 1 });
  assert.deepEqual(result, { ...page, eventsNextBeforeId: null });
});

test("trang chỉ có bản ghi trùng, id dạng số hay chuỗi, vẫn cập nhật con trỏ", () => {
  const result = appendEventPage(page, { events: [{ id: "5" }, { id: 4 }], has_more: true, next_before_id: 2 });
  assert.deepEqual(result, { ...page, eventsNextBeforeId: 2 });
});
