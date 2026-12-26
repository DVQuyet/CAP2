import { appendPage, nextCursorOf } from "../../../shared/utils/pagination.js";
import { asArray } from "./taskMembers.js";

export const EVENTS_PAGE_SIZE = 30;
// Máy chủ trả tối đa 100 sự kiện mỗi lần gọi.
const EVENTS_MAX_LIMIT = 100;

// Số sự kiện trang đầu cần xin để phủ phần người dùng đã "Tải thêm".
export function firstPageLimit(count) {
  return Math.min(Math.max(count, EVENTS_PAGE_SIZE), EVENTS_MAX_LIMIT);
}

export function toEventPage(data) {
  return { events: asArray(data.events), eventsNextBeforeId: nextCursorOf(data) };
}

export function appendEventPage(page, data) {
  return { ...page, events: appendPage(page.events, asArray(data.events)), eventsNextBeforeId: nextCursorOf(data) };
}

const hasEvent = (page, eventId) => page.events.some((event) => String(event.id) === String(eventId));

// Tải tiếp cho đủ số sự kiện đã hiện trước đó. Sự kiện đang chọn bị sự kiện mới đẩy khỏi cửa sổ
// (hoặc vừa tạo) thì tìm thêm đúng một trang. getWindow() đọc lại mỗi vòng vì "Tải thêm" có thể xong giữa chừng.
export async function fillEventWindow(firstPage, fetchEvents, getWindow) {
  let page = firstPage;
  const more = async (limit) => {
    page = appendEventPage(page, await fetchEvents({ limit, beforeId: page.eventsNextBeforeId }));
  };
  while (page.eventsNextBeforeId && page.events.length < getWindow().count) {
    const before = page.events.length;
    await more(firstPageLimit(getWindow().count - before));
    if (page.events.length === before) break;
  }
  const { keepId } = getWindow();
  if (keepId && page.eventsNextBeforeId && !hasEvent(page, keepId)) await more(EVENTS_PAGE_SIZE);
  return page;
}

// Tải lại không được ghi đè biểu mẫu đang mở của chính sự kiện đó.
export function shouldResetEventForm(selectedEvent, formEvent, isEditing) {
  if (selectedEvent === formEvent) return false;
  return !isEditing || String(selectedEvent?.id ?? "") !== String(formEvent?.id ?? "");
}
