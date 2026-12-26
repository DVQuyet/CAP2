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
