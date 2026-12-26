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

test("lịch mới: không gắn người, không lặp, mặc định cá nhân; thành viên chọn cả dòng họ thì gửi global để máy chủ giữ chờ duyệt", () => {
  const personal = buildEventPayload({ ...EMPTY_EVENT_FORM, title: " Họp " }, { date: "2026-01-02" });
  assert.deepEqual([personal.title, personal.person_id, personal.repeat_yearly, personal.visibility], ["Họp", null, false, "personal"]);
  assert.equal(buildEventPayload({ ...EMPTY_EVENT_FORM, title: "Họp", visibility: "global" }, { date: "2026-01-02" }).visibility, "global");
});

test("mở sửa sự kiện đang chờ duyệt: vẫn là yêu cầu cả dòng họ; sự kiện bị từ chối là lịch cá nhân cho tới khi gửi lại", () => {
  assert.equal(eventToForm({ ...SAVED, visibility: "personal", approval_status: "pending" }, false).visibility, "global");
  assert.equal(eventToForm({ ...SAVED, visibility: "personal", approval_status: "rejected" }, false).visibility, "personal");
  assert.equal(eventToForm({ ...SAVED, approval_status: "approved" }, false).visibility, "global");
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
