import { useState } from "react";
import { apiRequest } from "../../../services/api";
import useRequestScope from "../../../shared/hooks/useRequestScope.js";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { notify } from "../../../shared/utils/toast";
import { fromDateKey, toDateKey } from "../model/dateKey.js";
import { buildEventPayload, EMPTY_EVENT_FORM, eventToForm } from "../model/eventForm.js";

const sendEvent = (id, payload) => apiRequest(id ? `/api/calendar/events/${id}` : "/api/calendar/events", {
  method: id ? "PUT" : "POST",
  body: JSON.stringify(payload),
});

// State và thao tác của form tạo/sửa lịch.
export default function useCalendarEventForm({ t, canCreateGlobal, selectedDate, setSelectedDate, setCalendarStatus, reload }) {
  // Mỗi lần mở form là một đối tượng mới; null là đang đóng. Phản hồi của lần mở trước không được đóng form đang nhập.
  const [opening, setOpening] = useState(null);
  const [savingScope, setSavingScope] = useState(null);
  const { scope, isCurrent } = useRequestScope(opening);
  const showEventForm = opening !== null;
  const saving = savingScope === scope;
  const [editingEvent, setEditingEvent] = useState(null);
  const [eventForm, setEventForm] = useState(EMPTY_EVENT_FORM);

  const resetEventForm = () => {
    setEditingEvent(null);
    setEventForm({ ...EMPTY_EVENT_FORM });
  };

  const closeEventForm = () => {
    setOpening(null);
    resetEventForm();
  };

  // Lịch vừa bị xóa: đóng form nếu đang sửa đúng lịch đó (xét lúc xóa xong, không phải lúc bấm).
  const closeFormOf = (eventId) => {
    setOpening((current) => (current?.eventId === eventId ? null : current));
    setEditingEvent((current) => (current?.id === eventId ? null : current));
  };

  const openCreateForm = (template = null) => {
    setEditingEvent(null);
    setEventForm({
      ...EMPTY_EVENT_FORM,
      ...(template || {}),
      visibility: canCreateGlobal ? template?.visibility || EMPTY_EVENT_FORM.visibility : "personal",
    });
    setOpening({});
  };

  const openEditForm = (event) => {
    if (!event?.can_edit) {
      setCalendarStatus(t("vnCalendar.messages.noPermissionEdit"));
      return;
    }

    setEditingEvent(event);
    setSelectedDate((current) => fromDateKey(event.date || event.event_date) || current);
    setEventForm(eventToForm(event, canCreateGlobal));
    setOpening({ eventId: event.id });
  };

  const report = (text, tone) => {
    setCalendarStatus(text);
    notify(text, tone);
  };

  const saveEvent = async (event) => {
    event.preventDefault();
    if (saving) return;
    if (!eventForm.title.trim()) {
      report(t("vnCalendar.messages.titleRequired"), "error");
      return;
    }

    const date = editingEvent?.date || editingEvent?.event_date || toDateKey(selectedDate);
    const payload = buildEventPayload(eventForm, { date });
    setSavingScope(scope);
    try {
      setCalendarStatus(editingEvent ? t("vnCalendar.messages.updating") : t("vnCalendar.messages.saving"));
      const saved = await sendEvent(editingEvent?.id, payload);
      const scopeKey = saved?.event?.approval_status === "pending" ? "Pending" : payload.visibility === "global" ? "Global" : "Personal";
      if (isCurrent(scope)) closeEventForm();
      report(t(`vnCalendar.messages.saveSuccess${scopeKey}`), "success");
      reload();
    } catch (error) {
      report(friendlyErrorMessage(error, t), "error");
    } finally {
      setSavingScope((current) => (current === scope ? null : current));
    }
  };

  return {
    showEventForm, editingEvent, eventForm, setEventForm, closeFormOf, openCreateForm, openEditForm, closeEventForm, saveEvent, saving,
  };
}
