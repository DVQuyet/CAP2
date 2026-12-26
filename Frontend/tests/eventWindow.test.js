import test from "node:test";
import assert from "node:assert/strict";

import {
  fillEventWindow, firstPageLimit, shouldResetEventForm, toEventPage,
} from "../src/features/events-tasks/model/eventWindow.js";

// Máy chủ giả: sự kiện id giảm dần, phân trang theo con trỏ như API thật.
function fakeServer(total) {
  const all = Array.from({ length: total }, (_, index) => ({ id: total - index }));
  const calls = [];
  const fetchEvents = async ({ limit, beforeId }) => {
    calls.push(limit);
    const rest = beforeId ? all.filter((event) => event.id < beforeId) : all;
    const events = rest.slice(0, limit);
    const more = rest.length > limit;
    return { events, has_more: more, next_before_id: more ? events[events.length - 1].id : null };
  };
  return { fetchEvents, calls };
}

async function reload(server, view) {
  const getWindow = () => view;
  const first = toEventPage(await server.fetchEvents({ limit: firstPageLimit(view.count) }));
  return fillEventWindow(first, server.fetchEvents, getWindow);
}

test("lần đầu tải đúng một trang 30", async () => {
  const server = fakeServer(80);
  const page = await reload(server, { count: 0, keepId: "" });
  assert.equal(page.events.length, 30);
  assert.deepEqual(server.calls, [30]);
});

test("tải lại giữ đủ số sự kiện đã tải thêm, kể cả khi quá giới hạn 100 của máy chủ", async () => {
  const server = fakeServer(200);
  const page = await reload(server, { count: 150, keepId: "60" });
  assert.equal(page.events.length, 150);
  assert.equal(page.eventsNextBeforeId, 51);
  assert.deepEqual(server.calls, [100, 50]);
});

test("sự kiện đang chọn bị đẩy khỏi cửa sổ thì tải thêm một trang để giữ", async () => {
  const page = await reload(fakeServer(100), { count: 60, keepId: "40" });
  assert.ok(page.events.some((event) => event.id === 40));
  assert.equal(page.events.length, 90);
});

test("sự kiện đang chọn đã bị xóa thì chỉ tìm thêm đúng một trang", async () => {
  const server = fakeServer(200);
  await reload(server, { count: 30, keepId: "999" });
  assert.deepEqual(server.calls, [30, 30]);
});

test("Tải thêm xong trong lúc đang tải lại vẫn được giữ", async () => {
  const server = fakeServer(100);
  const view = { count: 30, keepId: "" };
  const first = toEventPage(await server.fetchEvents({ limit: 30 }));
  view.count = 60;
  assert.equal((await fillEventWindow(first, server.fetchEvents, () => view)).events.length, 60);
});

test("máy chủ trả trang rỗng mà vẫn còn con trỏ thì dừng", async () => {
  const page = await fillEventWindow(
    { events: [{ id: 1 }], eventsNextBeforeId: 1 },
    async () => ({ events: [], has_more: true, next_before_id: 1 }),
    () => ({ count: 5, keepId: "" }),
  );
  assert.equal(page.events.length, 1);
});

test("đang sửa sự kiện thì tải lại không nạp đè biểu mẫu; đổi sự kiện thì có", () => {
  const before = { id: 1, title: "cũ" };
  const after = { id: 1, title: "mới" };
  assert.equal(shouldResetEventForm(before, before, false), false);
  assert.equal(shouldResetEventForm(after, before, true), false);
  assert.equal(shouldResetEventForm(after, before, false), true);
  assert.equal(shouldResetEventForm({ id: 2 }, before, true), true);
  assert.equal(shouldResetEventForm(null, before, true), true);
});
