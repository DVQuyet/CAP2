// Form tạo/sửa lịch ở trang Lịch Việt.
process.env.TZ = "America/Los_Angeles";
import test from "node:test";
import assert from "node:assert/strict";
import { deferred, mount, settle, stubModule, translate } from "./helpers.reactHarness.js";

const saves = [];
stubModule("services/api.js", {
  apiRequest: (path, { body }) => { const call = { path, body: JSON.parse(body), ...deferred() }; saves.push(call); return call.promise; },
});
stubModule("shared/utils/toast.js", { notify() {} });
const { useState } = await import("react");
const { default: useCalendarEventForm } = await import("../src/features/calendar/hooks/useCalendarEventForm.js");
const { toDateKey } = await import("../src/features/calendar/model/dateKey.js");

const event = (id, date) => ({ id, date, title: `Lịch ${id}`, type: "family", can_edit: true, visibility: "personal" });
const submit = { preventDefault() {} };

function openPage() {
  saves.length = 0;
  return mount(() => {
    const [selectedDate, setSelectedDate] = useState(() => new Date(2026, 0, 1));
    const form = useCalendarEventForm({ t: translate, canCreateGlobal: true, selectedDate, setSelectedDate, setCalendarStatus() {}, reload() {} });
    return { ...form, selectedDate };
  });
}

test("trình duyệt ở múi giờ âm: mở sửa lịch vẫn chọn đúng ngày của lịch", () => {
  assert.equal(new Date("2026-12-26").getDate(), 25, "bài thử phải chạy ở múi giờ âm");
  const page = openPage();
  for (const date of ["2026-12-26", "2026-03-08", "2027-01-01"]) {
    page.result.openEditForm(event(1, date));
    assert.equal(toDateKey(page.result.selectedDate), date);
  }
});

test("lưu lịch này rồi mở form lịch khác: phản hồi về muộn không đóng form mới; bấm lưu hai lần chỉ gửi một", async () => {
  const page = openPage();
  page.result.openEditForm(event(1, "2026-12-26"));
  page.result.saveEvent(submit);
  page.result.saveEvent(submit);
  assert.equal(saves.length, 1);
  assert.equal(page.result.saving, true);
  page.result.openEditForm(event(2, "2026-12-27"));
  assert.equal(page.result.saving, false, "form mới lưu được ngay");
  page.result.setEventForm((form) => ({ ...form, title: "Đang nhập dở" }));
  saves[0].resolve({});
  await settle();
  assert.equal(page.result.showEventForm, true);
  assert.equal(page.result.editingEvent.id, 2);
  assert.equal(page.result.eventForm.title, "Đang nhập dở");

  page.result.saveEvent(submit);
  assert.equal(saves[1].path, "/api/calendar/events/2");
  saves[1].resolve({});
  await settle();
  assert.equal(page.result.showEventForm, false, "không mở form khác thì lưu xong đóng form");
});

test("lưu lỗi thì form còn nguyên và lưu lại được", async () => {
  const page = openPage();
  page.result.openCreateForm({ title: "Họp họ" });
  page.result.saveEvent(submit);
  saves[0].reject(Object.assign(new Error("x"), { status: 500 }));
  await settle();
  assert.deepEqual([page.result.showEventForm, page.result.saving, page.result.eventForm.title], [true, false, "Họp họ"]);
});

test("xóa đúng lịch đang sửa thì đóng form; đang sửa lịch khác thì form giữ nguyên", () => {
  const page = openPage();
  page.result.openEditForm(event(1, "2026-12-26"));
  page.result.setEventForm((form) => ({ ...form, title: "Đang nhập dở" }));
  page.result.closeFormOf(2);
  assert.deepEqual([page.result.showEventForm, page.result.eventForm.title], [true, "Đang nhập dở"]);
  page.result.closeFormOf(1);
  assert.equal(page.result.showEventForm, false);
  assert.equal(page.result.editingEvent, null);
  page.result.openCreateForm({ title: "Lịch mới" });
  page.result.closeFormOf(1);
  assert.equal(page.result.showEventForm, true);
});
