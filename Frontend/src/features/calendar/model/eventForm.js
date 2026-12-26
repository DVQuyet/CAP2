// Biểu mẫu lịch: chuyển giữa sự kiện máy chủ trả, state của form và dữ liệu gửi lên. Hàm thuần.

export const EVENT_FORM_TYPES = ["holiday", "family", "study", "birthday", "death_anniversary", "personal"];

// Lịch mới mặc định là lịch cá nhân; quản lý tự chọn "cả dòng họ" khi cần (tránh gửi nhắc tới cả họ ngoài ý muốn).
export const EMPTY_EVENT_FORM = {
  title: "", type: "holiday", time: "", note: "", visibility: "personal", reminder_days: "1", person_id: "", repeat_yearly: false,
};

// Loại ngoài danh sách chọn (vd. lịch cũ loại "lunar") vẫn phải có trong ô chọn, nếu không form hiện sai loại đang lưu.
export function eventTypeOptions(type) {
  return !type || EVENT_FORM_TYPES.includes(type) ? EVENT_FORM_TYPES : [type, ...EVENT_FORM_TYPES];
}

export function eventToForm(event, canCreateGlobal) {
  return {
    title: event.title || "",
    type: event.type || "holiday",
    time: event.time || event.event_time || "",
    note: event.note || "",
    // Sự kiện chờ duyệt lưu ở máy chủ như lịch riêng nhưng thực chất đang xin hiện cho cả họ: mở sửa vẫn là "cả dòng họ".
    visibility: event.approval_status === "pending" ? "global" : event.visibility || (canCreateGlobal ? "global" : "personal"),
    reminder_days: String(event.reminder_days ?? 1),
    person_id: event.person_id ? String(event.person_id) : "",
    repeat_yearly: Boolean(event.repeat_yearly),
  };
}

// Thành viên thường cũng gửi được "global": máy chủ giữ ở trạng thái chờ trưởng họ duyệt.
export function buildEventPayload(form, { date }) {
  return {
    date,
    title: form.title.trim(),
    type: form.type,
    time: form.time,
    note: form.note.trim(),
    visibility: form.visibility === "global" ? "global" : "personal",
    reminder_days: Number(form.reminder_days || 0),
    person_id: form.person_id ? Number(form.person_id) : null,
    repeat_yearly: Boolean(form.repeat_yearly),
  };
}

const personName = (person) =>
  String(person.display_name || [person.surname, person.middle_name, person.first_name].filter(Boolean).join(" ")).trim();

// Danh sách chọn người, xếp theo tên; `hint` (đời, năm sinh) để phân biệt người trùng tên.
// Người đang gắn mà không có trong danh sách (chưa tải xong, đã lưu trữ) vẫn giữ một dòng để không mất lựa chọn.
export function personOptions(people, selectedId = "") {
  const options = (people || [])
    .map((person) => ({
      id: String(person.id),
      name: personName(person),
      generation: person.generation || null,
      birthYear: String(person.birth_date || "").match(/^\d{4}/)?.[0] || "",
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "vi") || Number(a.id) - Number(b.id));
  const missing = selectedId && !options.some((option) => option.id === String(selectedId));
  return missing ? [{ id: String(selectedId), name: "", generation: null, birthYear: "" }, ...options] : options;
}
