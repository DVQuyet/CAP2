import { useState } from "react";
import { useTranslation } from "react-i18next";
import DateInput from "../../../shared/components/DateInput";
import { STATUS_LABELS, formatDate, fullName, toDateInput } from "../model/taskView.js";

function TaskEditForm({ t, task, isBusy, draft, setDraft, saveEdit, cancelEdit }) {
  return (
    <div className="assigned-task-edit-form">
      <label>
        <span>{t("eventsTasks.form.title")}</span>
        <input
          value={draft.title}
          onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
          placeholder={t("eventsTasks.placeholders.enterTaskTitle")}
        />
      </label>
      <label>
        <span>{t("eventsTasks.form.description")}</span>
        <textarea
          rows={3}
          value={draft.description}
          onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))}
          placeholder={t("eventsTasks.placeholders.enterDescription")}
        />
      </label>
      <label>
        <span>{t("eventsTasks.form.deadline")}</span>
        <DateInput
          value={draft.due_date}
          onChange={(event) => setDraft((current) => ({ ...current, due_date: event.target.value }))}
        />
      </label>
      <div className="assigned-task-edit-actions">
        <button className="task-btn task-btn-primary" type="button" disabled={isBusy} onClick={() => saveEdit(task)}>
          <span className="material-symbols-outlined">save</span>
          {t("common.saveChanges")}
        </button>
        <button className="task-btn task-btn-ghost" type="button" disabled={isBusy} onClick={cancelEdit}>
          {t("common.cancel")}
        </button>
      </div>
    </div>
  );
}

function TaskInfo({ t, task, isMember }) {
  return (
    <>
      <div className="task-item-head">
        <h3>{task.title}</h3>
        <span className={`task-status status-${task.status}`}>{t(STATUS_LABELS[task.status] || task.status)}</span>
      </div>
      {task.description && <p>{task.description}</p>}
      <div className="task-meta">
        {!isMember && <span>{t("eventsTasks.form.assignee")}: {fullName(task)}</span>}
        <span>{t("eventsTasks.form.event")}: {task.event_title || t("eventsTasks.placeholders.noEventLinked")}</span>
        <span>{t("eventsTasks.form.manager")}: {task.manager_name || t("eventsTasks.form.manager")}</span>
        <span>{t("eventsTasks.form.deadlineShort")}: {formatDate(task.due_date, false, t)}</span>
        <span>{t("eventsTasks.form.assignedAt")}: {formatDate(task.assigned_at || task.created_at, true, t)}</span>
        {task.completed_at && <span>{t("eventsTasks.form.completedAt")}: {formatDate(task.completed_at, true, t)}</span>}
      </div>
    </>
  );
}

function TaskItem({
  t, task, editingTaskId, savingTaskId, isMember, canManage, draft, setDraft,
  saveEdit, cancelEdit, beginEdit, onDeleteTask, onUpdateStatus,
}) {
  const taskKey = task.task_id || task.id;
  const isEditing = String(editingTaskId || "") === String(taskKey);
  const isBusy = savingTaskId === taskKey || savingTaskId === task.id;

  return (
    <article className={`task-item assigned-task-item ${canManage ? "is-manageable" : ""}`}>
      <div className="task-item-main">
        {isEditing ? (
          <TaskEditForm
            t={t} task={task} isBusy={isBusy} draft={draft} setDraft={setDraft}
            saveEdit={saveEdit} cancelEdit={cancelEdit}
          />
        ) : (
          <TaskInfo t={t} task={task} isMember={isMember} />
        )}
      </div>

      {canManage && !isEditing && (
        <div className="assigned-task-hover-actions" aria-label={t("eventsTasks.actions.taskActions")}>
          <button
            className="task-icon-btn"
            type="button"
            disabled={isBusy}
            onClick={() => beginEdit(task)}
            title={t("common.edit")}
            aria-label={t("common.edit")}
          >
            <span className="material-symbols-outlined">edit</span>
          </button>
          <button
            className="task-icon-btn is-danger"
            type="button"
            disabled={isBusy}
            onClick={() => onDeleteTask(task)}
            title={t("common.delete")}
            aria-label={t("common.delete")}
          >
            <span className="material-symbols-outlined">delete</span>
          </button>
        </div>
      )}

      {isMember && task.status !== "completed" && (
        <div className="task-actions">
          <button className="task-btn task-btn-ghost" type="button" disabled={savingTaskId === task.id || task.status === "in_progress"} onClick={() => onUpdateStatus(task.id, "in_progress")}>
            {t("eventsTasks.status.in_progress")}
          </button>
          <button className="task-btn task-btn-primary" type="button" disabled={savingTaskId === task.id} onClick={() => onUpdateStatus(task.id, "completed")}>
            {t("eventsTasks.status.completed")}
          </button>
        </div>
      )}
    </article>
  );
}

export default function TaskList({
  title,
  tasks,
  isMember = false,
  canManage = false,
  savingTaskId = null,
  onUpdateStatus = () => {},
  onUpdateTask = async () => false,
  onDeleteTask = () => {},
}) {
  const { t } = useTranslation();
  const displayTitle = title || t("eventsTasks.placeholders.assignmentHistory");
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [draft, setDraft] = useState({ title: "", description: "", due_date: "" });

  const beginEdit = (task) => {
    const id = task.task_id || task.id;
    setEditingTaskId(id);
    setDraft({
      title: task.title || "",
      description: task.description || "",
      due_date: toDateInput(task.due_date),
    });
  };

  const cancelEdit = () => {
    setEditingTaskId(null);
    setDraft({ title: "", description: "", due_date: "" });
  };

  const saveEdit = async (task) => {
    const ok = await onUpdateTask(task, draft);
    if (ok !== false) cancelEdit();
  };

  return (
    <div className="task-card task-history-card">
      <div className="task-card-title">
        <span className="material-symbols-outlined">view_list</span>
        <h2>{displayTitle}</h2>
      </div>
      <div className="task-list">
        {tasks.map((task) => (
          <TaskItem
            key={task.id} task={task} t={t} isMember={isMember} canManage={canManage}
            editingTaskId={editingTaskId} savingTaskId={savingTaskId} draft={draft} setDraft={setDraft}
            saveEdit={saveEdit} cancelEdit={cancelEdit} beginEdit={beginEdit}
            onDeleteTask={onDeleteTask} onUpdateStatus={onUpdateStatus}
          />
        ))}
        {!tasks.length && <div className="task-empty">{t("eventsTasks.placeholders.noTasks")}</div>}
      </div>
    </div>
  );
}
