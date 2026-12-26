import { isoToVietnamDate, vietnamDateToIso } from "../../../shared/utils/dateFormat.js";
import { asArray } from "./taskMembers.js";
import { toDateInput } from "./taskView.js";

export const clampAiTaskCount = (value) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 5;
  return Math.min(Math.max(Math.round(parsed), 1), 20);
};

export function normalizeAiTasks(items, fallbackEventId, limit, makeId) {
  const maxItems = limit ? clampAiTaskCount(limit) : null;
  const normalized = asArray(items)
    .map((item, index) => ({
      id: makeId(index),
      selected: true,
      event_id: item.event_id || fallbackEventId || null,
      member_account_ids: [],
      title: String(item.title || "").trim(),
      description: String(item.description || "").trim(),
      due_date: isoToVietnamDate(item.due_date),
      suggested_role: String(item.suggested_role || "").trim(),
      status: item.status || "assigned",
    }))
    .filter((item) => item.title);

  return maxItems ? normalized.slice(0, maxItems) : normalized;
}

export function aiEventForm(aiEvent) {
  return {
    title: aiEvent.title || "",
    start_date: isoToVietnamDate(aiEvent.start_date || aiEvent.event_date),
    end_date: isoToVietnamDate(aiEvent.end_date || aiEvent.start_date || aiEvent.event_date),
    description: aiEvent.description || "",
  };
}

export function existingAiTasks(selectedTasks, aiTaskSuggestions, selectedEvent) {
  return [
    ...selectedTasks.map((task) => ({
      id: task.task_id || task.id,
      event_id: task.event_id || selectedEvent.id,
      title: task.title,
      description: task.description,
      due_date: toDateInput(task.due_date),
      status: task.status,
      source: "assigned",
    })),
    ...aiTaskSuggestions.map((task) => ({
      id: task.id,
      event_id: task.event_id || selectedEvent.id,
      title: task.title,
      description: task.description,
      due_date: vietnamDateToIso(task.due_date) || null,
      status: task.status || "assigned",
      source: "ai_suggestion",
    })),
  ];
}

export function appendTranscript(current, transcript) {
  const prompt = String(current || "").trim();
  if (!prompt) return transcript;
  const separator = /[.!?…]$/.test(prompt) ? " " : ". ";
  return `${prompt}${separator}${transcript}`;
}
