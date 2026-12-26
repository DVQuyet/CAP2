import { vietnamDateToIso } from "../../../shared/utils/dateFormat.js";
import { getEventStartDate, getEventEndDate, toDateInput } from "./taskView.js";

export function toEditEventForm(selectedEvent) {
  return {
    title: selectedEvent?.title || "",
    start_date: selectedEvent ? toDateInput(getEventStartDate(selectedEvent)) : "",
    end_date: selectedEvent ? toDateInput(getEventEndDate(selectedEvent)) : "",
    description: selectedEvent?.description || "",
  };
}

export function eventFormError(eventForm) {
  if (!eventForm.title.trim()) return "eventsTasks.messages.enterEventTitle";
  if (!eventForm.start_date) return "eventsTasks.messages.enterStartDate";
  if (eventForm.end_date && vietnamDateToIso(eventForm.end_date) < vietnamDateToIso(eventForm.start_date)) {
    return "eventsTasks.messages.invalidDateRange";
  }
  return null;
}

export function eventPayload(eventForm, isAdmin, clanId) {
  return {
    title: eventForm.title.trim(),
    event_date: vietnamDateToIso(eventForm.start_date) || null,
    start_date: vietnamDateToIso(eventForm.start_date) || null,
    end_date: vietnamDateToIso(eventForm.end_date || eventForm.start_date) || null,
    description: eventForm.description.trim(),
    ...(isAdmin && clanId ? { clan_id: Number(clanId) } : {}),
  };
}

export function taskFormError(selectedEventId, memberIds, form) {
  if (!selectedEventId) return "eventsTasks.messages.selectEventFirst";
  if (!memberIds.length) return "eventsTasks.messages.selectMemberFirst";
  if (!form.title.trim()) return "eventsTasks.messages.enterTaskTitle";
  return null;
}

export function taskPayload(form, selectedEventId, memberIds, isAdmin, clanId) {
  return {
    ...form,
    title: form.title.trim(),
    description: form.description.trim(),
    due_date: vietnamDateToIso(form.due_date) || null,
    event_id: Number(selectedEventId),
    member_ids: memberIds,
    ...(isAdmin && clanId ? { clan_id: Number(clanId) } : {}),
  };
}

export function taskDraft(draft) {
  const title = String(draft?.title || "").trim();
  const description = String(draft?.description || "").trim();
  const dueDate = draft?.due_date || null;
  return { title, description, dueDate };
}

export function suggestionError(task, { title, description, dueDate }, memberIds) {
  if (!task.selected) return "eventsTasks.messages.taskNotSelected";
  if (!title) return "eventsTasks.messages.enterTaskTitle";
  if (!description) return "eventsTasks.messages.enterDescription";
  if (!dueDate) return "eventsTasks.messages.enterDeadline";
  if (!memberIds.length) return "eventsTasks.messages.selectMemberFirst";
  return null;
}

export function suggestionMemberIds(task) {
  return Array.isArray(task.member_account_ids)
    ? task.member_account_ids
        .map(Number)
        .filter((id) => Number.isFinite(id) && id > 0)
    : [];
}

export function suggestionFields(task, bulkAssigning) {
  const titleOk = Boolean(String(task.title || "").trim());
  const descriptionOk = Boolean(String(task.description || "").trim());
  const dueDateOk = Boolean(task.due_date);
  const assigneeOk = Array.isArray(task.member_account_ids) && task.member_account_ids.length > 0;
  const canSend = task.selected && titleOk && descriptionOk && dueDateOk && assigneeOk && !bulkAssigning;
  return { titleOk, descriptionOk, dueDateOk, assigneeOk, canSend };
}
