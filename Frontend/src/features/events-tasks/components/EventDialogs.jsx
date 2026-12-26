import DateInput from "../../../shared/components/DateInput";
import { eventStatusClass, eventStatusLabel } from "../model/taskView.js";
import MemberCombobox from "./MemberCombobox";

export function EditEventDialog({
  t, selectedEvent, editEventForm, setEditEventForm, saveEvent, deleteEvent, saving, setShowEditEventModal,
}) {
  return (
    <div className="task-modal-backdrop" role="presentation" onMouseDown={() => setShowEditEventModal(false)}>
      <form className="task-modal-card task-form event-edit-card" onSubmit={saveEvent} role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
        <div className="task-modal-head">
          <div className="task-card-title">
            <span className="material-symbols-outlined">edit_calendar</span>
            <h2>{t("eventsTasks.actions.editEvent")}</h2>
          </div>
          <button className="task-icon-btn" type="button" onClick={() => setShowEditEventModal(false)} aria-label={t("common.close")}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <label>
          <span>{t("eventsTasks.form.eventName")}</span>
          <input value={editEventForm.title} onChange={(event) => setEditEventForm((prev) => ({ ...prev, title: event.target.value }))} />
        </label>
        <label>
          <span>{t("eventsTasks.form.startDate")}</span>
          <DateInput value={editEventForm.start_date} onChange={(event) => setEditEventForm((prev) => ({ ...prev, start_date: event.target.value }))} />
        </label>
        <label>
          <span>{t("eventsTasks.form.endDate")}</span>
          <DateInput value={editEventForm.end_date} onChange={(event) => setEditEventForm((prev) => ({ ...prev, end_date: event.target.value }))} />
        </label>
        <label>
          <span>{t("common.status.title")}</span>
          <div className={`event-status-pill ${eventStatusClass(selectedEvent.status)}`}>{eventStatusLabel(selectedEvent.status, t)}</div>
        </label>
        <label>
          <span>{t("eventsTasks.form.description")}</span>
          <textarea value={editEventForm.description} onChange={(event) => setEditEventForm((prev) => ({ ...prev, description: event.target.value }))} rows={5} placeholder={t("eventsTasks.placeholders.enterEventDescription")} />
        </label>
        <div className="task-form-actions task-modal-actions">
          <button className="task-btn task-btn-primary" type="submit" disabled={saving}>
            <span className="material-symbols-outlined">save</span>
            {t("common.saveChanges")}
          </button>
          <button className="task-btn task-btn-danger" type="button" onClick={deleteEvent} disabled={saving}>
            <span className="material-symbols-outlined">delete</span>
            {t("eventsTasks.actions.deleteEvent")}
          </button>
        </div>
      </form>
    </div>
  );
}

export function AssignTaskDialog({ t, setShowAssignTaskModal, submitTask, selectedEvent, members, form, setForm, saving }) {
  return (
    <div className="task-modal-backdrop" role="presentation" onMouseDown={() => setShowAssignTaskModal(false)}>
      <form className="task-modal-card task-form event-assign-card" onSubmit={submitTask} role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
        <div className="task-modal-head">
          <div className="task-card-title">
            <span className="material-symbols-outlined">assignment_add</span>
            <h2>{t("eventsTasks.actions.createTask")}</h2>
          </div>
          <button className="task-icon-btn" type="button" onClick={() => setShowAssignTaskModal(false)} aria-label={t("common.close")}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <div className="selected-event-banner">
          <span className="material-symbols-outlined">event</span>
          <div>
            <strong>{selectedEvent.title}</strong>
            <small>{t("eventsTasks.placeholders.assignTaskHelp")}</small>
          </div>
        </div>
        <div className="task-field">
          <span>{t("eventsTasks.form.assignee")}</span>
          <MemberCombobox members={members} value={form.member_ids} disabled={saving || !members.length} onChange={(memberIds) => setForm((prev) => ({ ...prev, member_ids: memberIds }))} />
        </div>
        <label>
          <span>{t("eventsTasks.form.taskName")}</span>
          <input value={form.title} onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))} placeholder={t("eventsTasks.placeholders.taskTitleExample")} />
        </label>
        <label>
          <span>{t("eventsTasks.form.description")}</span>
          <textarea value={form.description} onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))} rows={4} placeholder={t("eventsTasks.placeholders.enterDescription")} />
        </label>
        <label>
          <span>{t("eventsTasks.form.deadline")}</span>
          <DateInput value={form.due_date} onChange={(event) => setForm((prev) => ({ ...prev, due_date: event.target.value }))} />
        </label>
        <div className="task-form-actions task-modal-actions">
          <button className="task-btn task-btn-primary" type="submit" disabled={saving || !members.length}>
            <span className="material-symbols-outlined">send</span>
            {saving ? t("common.saving") : t("eventsTasks.actions.createTask")}
          </button>
        </div>
        {!members.length && <p className="task-note">{t("eventsTasks.placeholders.noActiveMembers")}</p>}
      </form>
    </div>
  );
}

export function CreateEventDialog({
  t, eventForm, setEventForm, submitEvent, saving, requestClose, closeCreateForm, createFormDirty, backdropProps,
}) {
  return (
    <div className="task-modal-backdrop" role="presentation" {...backdropProps(closeCreateForm, createFormDirty)}>
      <form
        className="task-modal-card quick-event-form"
        onSubmit={submitEvent}
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-event-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="task-modal-head">
          <div className="task-card-title">
            <span className="material-symbols-outlined">event_upcoming</span>
            <div>
              <h2 id="create-event-title">{t("eventsTasks.actions.addEvent")}</h2>
              <p>{t("eventsTasks.placeholders.addEventHelp")}</p>
            </div>
          </div>
          <button className="task-icon-btn" type="button" onClick={() => requestClose(closeCreateForm, createFormDirty)} aria-label={t("eventsTasks.actions.closeAdd")}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <label>
          <span>{t("eventsTasks.form.eventName")}</span>
          <input
            value={eventForm.title}
            onChange={(event) => setEventForm((prev) => ({ ...prev, title: event.target.value }))}
            placeholder={t("eventsTasks.placeholders.eventTitleExample")}
            autoFocus
          />
        </label>
        <label>
          <span>{t("eventsTasks.form.startDate")}</span>
          <DateInput value={eventForm.start_date} onChange={(event) => setEventForm((prev) => ({ ...prev, start_date: event.target.value }))} />
        </label>
        <label>
          <span>{t("eventsTasks.form.endDate")}</span>
          <DateInput value={eventForm.end_date} onChange={(event) => setEventForm((prev) => ({ ...prev, end_date: event.target.value }))} />
        </label>
        <label>
          <span>{t("eventsTasks.form.descriptionShort")}</span>
          <textarea value={eventForm.description} onChange={(event) => setEventForm((prev) => ({ ...prev, description: event.target.value }))} rows={4} placeholder={t("eventsTasks.placeholders.eventDescriptionHint")} />
        </label>

        <div className="task-form-actions task-modal-actions">
          <button className="task-btn task-btn-primary" type="submit" disabled={saving}>
            <span className="material-symbols-outlined">add</span>
            {saving ? t("common.saving") : t("eventsTasks.actions.saveEvent")}
          </button>
          <button className="task-btn task-btn-ghost" type="button" onClick={() => requestClose(closeCreateForm, createFormDirty)}>
            {t("common.cancel")}
          </button>
        </div>
      </form>
    </div>
  );
}
