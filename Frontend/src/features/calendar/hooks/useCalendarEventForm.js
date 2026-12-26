import { useState } from "react";
import { apiRequest } from "../../../services/api";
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
  const [showEventForm, setShowEventForm] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [eventForm, setEventForm] = useState(EMPTY_EVENT_FORM);

  const resetEventForm = () => {
    setEditingEvent(null);
    setEventForm({ ...EMPTY_EVENT_FORM });
  };

  const openCreateForm = (template = null) => {
    setEditingEvent(null);
    setEventForm({
      ...EMPTY_EVENT_FORM,
      ...(template || {}),
      visibility: canCreateGlobal ? template?.visibility || EMPTY_EVENT_FORM.visibility : "personal",
    });
    setShowEventForm(true);
  };

  const openEditForm = (event) => {
    if (!event?.can_edit) {
      setCalendarStatus(t("vnCalendar.messages.noPermissionEdit"));
      return;
    }

    setEditingEvent(event);
    setSelectedDate((current) => fromDateKey(event.date || event.event_date) || current);
    setEventForm(eventToForm(event, canCreateGlobal));
    setShowEventForm(true);
  };

  const saveEvent = async (event) => {
    event.preventDefault();
    if (!eventForm.title.trim()) {
      setCalendarStatus(t("vnCalendar.messages.titleRequired"));
      notify(t("vnCalendar.messages.titleRequired"), "error");
      return;
    }

    const payload = buildEventPayload(eventForm, {
      date: editingEvent?.date || editingEvent?.event_date || toDateKey(selectedDate),
      canCreateGlobal,
    });

    try {
      setCalendarStatus(editingEvent ? t("vnCalendar.messages.updating") : t("vnCalendar.messages.saving"));
      await sendEvent(editingEvent?.id, payload);

      setEventForm({ ...EMPTY_EVENT_FORM });
      setEditingEvent(null);
      setShowEventForm(false);
      const saved = t(payload.visibility === "global" ? "vnCalendar.messages.saveSuccessGlobal" : "vnCalendar.messages.saveSuccessPersonal");
      setCalendarStatus(saved);
      notify(saved, "success");
      reload();
    } catch (error) {
      const failure = friendlyErrorMessage(error, t);
      setCalendarStatus(failure);
      notify(failure, "error");
    }
  };

  const closeEventForm = () => {
    setShowEventForm(false);
    resetEventForm();
  };

  return {
    showEventForm, editingEvent, eventForm, setEventForm, resetEventForm, openCreateForm, openEditForm, closeEventForm, saveEvent,
  };
}
