import { formatDateTimeVN, formatDateVN, isoToVietnamDate } from "../../../shared/utils/dateFormat.js";
import { normalizeSearchText } from "../../../shared/utils/searchText.js";

export const STATUS_LABELS = {
  assigned: "eventsTasks.status.assigned",
  in_progress: "eventsTasks.status.in_progress",
  completed: "eventsTasks.status.completed",
};

export function fullName(item) {
  return (
    item?.member_name ||
    item?.display_name ||
    [item?.surname, item?.middle_name, item?.first_name].filter(Boolean).join(" ").trim() ||
    item?.account_email ||
    item?.email ||
    "eventsTasks.placeholders.noName"
  );
}

export function formatDate(value, withTime = false, t = (s) => s) {
  if (!value) return t("eventsTasks.placeholders.notSet");
  return withTime ? formatDateTimeVN(value) : formatDateVN(value);
}

export function toDateInput(value) {
  return isoToVietnamDate(value);
}

export function eventStatusLabel(status, t = (s) => s) {
  if (status === "ongoing") return t("eventsTasks.status.ongoing");
  if (status === "ended") return t("eventsTasks.status.ended");
  return t("eventsTasks.status.upcoming");
}

export function eventStatusClass(status) {
  if (status === "ongoing") return "is-ongoing";
  if (status === "ended") return "is-ended";
  return "is-upcoming";
}

export function getEventStartDate(event) {
  return event?.start_date || event?.event_date || event?.date || "";
}

export function getEventEndDate(event) {
  return event?.end_date || event?.start_date || event?.event_date || event?.date || "";
}

export function formatEventRange(event, t = (s) => s) {
  const start = getEventStartDate(event);
  const end = getEventEndDate(event);
  if (!start && !end) return t("eventsTasks.placeholders.noTime");
  if (!end || start === end) return formatDate(start, false, t);
  return `${formatDate(start, false, t)} - ${formatDate(end, false, t)}`;
}

export function summarizeTasks(tasks) {
  return {
    total: tasks.length,
    open: tasks.filter((task) => task.status !== "completed").length,
    inProgress: tasks.filter((task) => task.status === "in_progress").length,
    completed: tasks.filter((task) => task.status === "completed").length,
  };
}

export function filterMembers(members, search) {
  const q = normalizeSearchText(search);
  if (!q) return members;
  return members.filter((member) => normalizeSearchText(`${fullName(member)} ${member.account_id}`).includes(q));
}

export function filterEvents(events, searchTerm) {
  const q = normalizeSearchText(searchTerm);
  if (!q) return events;
  return events.filter((event) => normalizeSearchText(`${event.title || ""} ${event.description || ""} ${event.clan_name || ""}`).includes(q));
}

export function tasksForEvent(tasks, selectedEventId) {
  if (!selectedEventId) return tasks;
  return tasks.filter((task) => String(task.event_id || "") === String(selectedEventId));
}

export function findEvent(events, selectedEventId) {
  return events.find((item) => String(item.id) === String(selectedEventId)) || null;
}

export function findLinkedTask(tasks, linkedTaskId) {
  return linkedTaskId ? tasks.find((t) => String(t.task_id || t.id) === String(linkedTaskId)) : null;
}
