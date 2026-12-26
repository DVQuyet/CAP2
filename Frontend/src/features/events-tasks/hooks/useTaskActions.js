import { useState } from "react";
import { assignTaskAPI, bulkAssignTasksAPI, deleteAssignedTaskAPI, updateAssignedTaskAPI } from "../../../api/managerService";
import { updateMemberTaskStatus } from "../../../api/memberService";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { useConfirm } from "../../../shared/components/confirmContext.js";
import { vietnamDateToIso } from "../../../shared/utils/dateFormat.js";
import {
  suggestionError, suggestionMemberIds, taskDraft, taskFormError, taskPayload,
} from "../model/taskForms.js";

function assignmentHandler({
  t, isAdmin, clanId, selectedEventId, form, setForm, setSaving, setShowAssignTaskModal, setError, setMessage, loadData,
}) {
  const submitTask = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");
    const memberIds = form.member_ids.map((id) => Number(id)).filter((id) => Number.isFinite(id));
    const validationError = taskFormError(selectedEventId, memberIds, form);
    if (validationError) {
      setError(t(validationError));
      return;
    }

    setSaving(true);
    try {
      const payload = taskPayload(form, selectedEventId, memberIds, isAdmin, clanId);
      const result = await assignTaskAPI(payload);
      setMessage(t("eventsTasks.messages.taskAssigned", { count: result.assigned_count || memberIds.length }));
      setForm({ event_id: String(selectedEventId), member_ids: [], title: "", description: "", due_date: "" });
      setShowAssignTaskModal(false);
      loadData();
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  return submitTask;
}

function useSuggestionAssignment({ t, isAdmin, clanId, selectedEvent, setError, setMessage, setAiTaskSuggestions, loadData }) {
  const [bulkAssigning, setBulkAssigning] = useState(false);

  const submitSingleAiTaskSuggestion = async (task) => {
    // Gợi ý gắn với một sự kiện thì chỉ giao được vào đúng sự kiện đó.
    if (!selectedEvent || (task.event_id && String(task.event_id) !== String(selectedEvent.id))) {
      setError(t("eventsTasks.messages.selectEventFirst"));
      return;
    }

    const draft = taskDraft(task);
    const memberIds = suggestionMemberIds(task);
    const validationError = suggestionError(task, draft, memberIds);
    if (validationError) {
      setError(t(validationError));
      return;
    }
    const { title, description, dueDate } = draft;

    setError("");
    setMessage("");
    setBulkAssigning(true);

    try {
      const result = await bulkAssignTasksAPI({
        event_id: Number(selectedEvent.id),
        ...(isAdmin && clanId ? { clan_id: Number(clanId) } : {}),
        tasks: [
          {
            title,
            description,
            due_date: vietnamDateToIso(dueDate) || null,
            member_account_ids: memberIds,
          },
        ],
      });

      setMessage(result?.message || t("eventsTasks.messages.taskAssignedOne", { title }));

      setAiTaskSuggestions((prev) =>
        prev.filter((item) => item.id !== task.id)
      );

      loadData();
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
    } finally {
      setBulkAssigning(false);
    }
  };

  return { bulkAssigning, submitSingleAiTaskSuggestion };
}

function assignedTaskHandlers({ t, isAdmin, clanId, setError, setMessage, loadData }, setSavingTaskId, confirm) {
  const updateAssignedTask = async (task, draft) => {
    const taskId = Number(task?.task_id || task?.id);
    if (!Number.isFinite(taskId) || taskId <= 0) {
      setError(t("eventsTasks.messages.invalidTask"));
      return false;
    }

    const { title, description, dueDate } = taskDraft(draft);

    if (!title) {
      setError(t("eventsTasks.messages.enterTaskTitle"));
      return false;
    }

    setSavingTaskId(taskId);
    setError("");
    setMessage("");
    try {
      const result = await updateAssignedTaskAPI(taskId, {
        title,
        description,
        due_date: vietnamDateToIso(dueDate) || null,
        ...(isAdmin && clanId ? { clan_id: Number(clanId) } : {}),
      });
      setMessage(result?.message || t("eventsTasks.messages.taskUpdated"));
      loadData();
      return true;
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
      return false;
    } finally {
      setSavingTaskId(null);
    }
  };

  const deleteAssignedTask = async (task) => {
    const taskId = Number(task?.task_id || task?.id);
    if (!Number.isFinite(taskId) || taskId <= 0) {
      setError(t("eventsTasks.messages.invalidTask"));
      return;
    }

    const ok = await confirm({ message: t("eventsTasks.messages.confirmDeleteTask", { title: task?.title || "" }), tone: "danger" });
    if (!ok) return;

    setSavingTaskId(taskId);
    setError("");
    setMessage("");
    try {
      const result = await deleteAssignedTaskAPI(taskId, {
        ...(isAdmin && clanId ? { clan_id: Number(clanId) } : {}),
      });
      setMessage(result?.message || t("eventsTasks.messages.taskDeleted"));
      loadData();
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
    } finally {
      setSavingTaskId(null);
    }
  };

  return { updateAssignedTask, deleteAssignedTask };
}

export default function useTaskActions(options) {
  const { t, setError, setMessage, loadData } = options;
  const confirm = useConfirm();
  const [savingTaskId, setSavingTaskId] = useState(null);
  const assignments = useSuggestionAssignment(options);

  const updateTaskStatus = async (taskId, status) => {
    setSavingTaskId(taskId);
    setError("");
    setMessage("");
    try {
      await updateMemberTaskStatus(taskId, status);
      setMessage(status === "completed" ? t("eventsTasks.messages.completedSuccess") : t("eventsTasks.messages.statusUpdated"));
      loadData();
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
    } finally {
      setSavingTaskId(null);
    }
  };

  return {
    ...assignments, submitTask: assignmentHandler(options), savingTaskId, updateTaskStatus,
    ...assignedTaskHandlers(options, setSavingTaskId, confirm),
  };
}
