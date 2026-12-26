import assert from "node:assert/strict";
import test from "node:test";
import { buildEventPayload, EMPTY_EVENT_FORM, EVENT_FORM_TYPES, eventToForm, eventTypeOptions, personOptions } from "../src/features/calendar/model/eventForm.js";

const SAVED = {
  id: 9, title: "Giỗ cụ Khải", type: "death_anniversary", date: "2026-03-04", time: "08:00", note: "Ở nhà thờ",
  visibility: "global", reminder_days: 7, person_id: 12, repeat_yearly: true,
};

test("mở form sửa rồi lưu ngay thì gửi lại đúng mọi giá trị đang lưu, gồm người gắn và lặp hằng năm", () => {
  const payload = buildEventPayload(eventToForm(SAVED, true), { date: SAVED.date, canCreateGlobal: true });
  const { id: _id, ...expected } = SAVED;
  assert.deepEqual(payload, expected);
});

test("bỏ người gắn và tắt lặp thì gửi null / false, không bỏ trống trường (máy chủ sẽ giữ giá trị cũ)", () => {
  const form = { ...eventToForm(SAVED, true), person_id: "", repeat_yearly: false };
  const payload = buildEventPayload(form, { date: SAVED.date, canCreateGlobal: true });
  assert.equal(payload.person_id, null);
  assert.equal(payload.repeat_yearly, false);
});

test("lịch mới: không gắn người, không lặp; thành viên luôn là lịch cá nhân", () => {
  const payload = buildEventPayload({ ...EMPTY_EVENT_FORM, title: " Họp ", visibility: "global" }, { date: "2026-01-02", canCreateGlobal: false });
  assert.deepEqual([payload.title, payload.person_id, payload.repeat_yearly, payload.visibility], ["Họp", null, false, "personal"]);
});

test("loại đang lưu ngoài danh sách vẫn có trong ô chọn", () => {
  assert.deepEqual(eventTypeOptions("lunar"), ["lunar", ...EVENT_FORM_TYPES]);
  assert.equal(eventTypeOptions("birthday"), EVENT_FORM_TYPES);
});

test("danh sách người xếp theo tên, giữ người đang gắn dù chưa tải xong", () => {
  const people = [
    { id: 2, display_name: "Trần Bình", generation: 3, birth_date: "1950-01-01" },
    { id: 1, surname: "Trần", middle_name: "Văn", first_name: "An" },
  ];
  assert.deepEqual(personOptions(people, "2").map((item) => item.id), ["2", "1"]);
  assert.equal(personOptions(people)[0].birthYear, "1950");
  assert.deepEqual(personOptions([], "7").map((item) => item.id), ["7"]);
  assert.deepEqual(personOptions(people, "7").map((item) => item.id), ["7", "2", "1"]);
});
