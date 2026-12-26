import { formatEventRange } from "../model/taskView.js";
import AiTaskPanel from "./AiTaskPanel";
import TaskList from "./TaskList";
import { EditEventDialog, AssignTaskDialog } from "./EventDialogs";

function EventActions({ t, requestAiTaskCreate, aiLoading, setShowAssignTaskModal, setShowEditEventModal }) {
  return (
    <div className="event-action-strip premium-dark-glass" style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1.25rem' }}>
      <div>
        <strong style={{ color: 'var(--color-gold-metal)', fontSize: '1.1rem', display: 'block' }}>{t("eventsTasks.actions.manageEvent")}</strong>
        <small style={{ color: 'var(--color-ink-brown-1)' }}>{t("eventsTasks.placeholders.manageEventHelp")}</small>
      </div>
      <div className="event-action-buttons">
        <button className="task-btn task-btn-primary" type="button" onClick={requestAiTaskCreate} disabled={aiLoading}>
          <span className="material-symbols-outlined">auto_awesome</span>
          {aiLoading ? t("eventsTasks.actions.aiGenerating") : t("eventsTasks.actions.aiGenerate")}
        </button>
        <button className="task-btn task-btn-ghost" type="button" onClick={() => setShowAssignTaskModal(true)}>
          <span className="material-symbols-outlined">assignment_add</span>
          {t("eventsTasks.actions.createTask")}
        </button>
        <button className="task-btn task-btn-ghost" type="button" onClick={() => setShowEditEventModal(true)}>
          <span className="material-symbols-outlined">edit_calendar</span>
          {t("eventsTasks.actions.editEvent")}
        </button>
      </div>
    </div>
  );
}

export default function EventDetails({ t, selection, feedback, ai, forms, eventActions, taskActions, VoiceRecorder }) {
  const { selectedEvent, selectedTasks, members, returnToEventList, eventListLabel } = selection;
  const { message, error } = feedback;
  const { aiTaskTotal, requestAiTaskCreate, aiLoading } = ai;
  const { updateAssignedTask, deleteAssignedTask, savingTaskId, bulkAssigning, submitSingleAiTaskSuggestion } = taskActions;
  return (
    <>
      <header className="page-header page-heading-on-dark">
          <div className="breadcrumb-nav">
              <button type="button" className="breadcrumb-link" onClick={returnToEventList}>
                {eventListLabel}
              </button>
              <span className="separator">/</span>
              <span className="active">{selectedEvent.title}</span>
          </div>
          <h1>{selectedEvent.title}</h1>
      </header>
      {message && <div className="task-alert is-success">{message}</div>}
      {error && <div className="task-alert is-error" role="alert">{error}</div>}

      <EventActions
        t={t} requestAiTaskCreate={requestAiTaskCreate} aiLoading={aiLoading}
        setShowAssignTaskModal={forms.setShowAssignTaskModal} setShowEditEventModal={forms.setShowEditEventModal}
      />

      <div className="event-detail-summary premium-dark-glass" style={{ marginBottom: '1.5rem', display: 'flex', gap: '2rem', padding: '1rem 1.5rem' }}>
        <span><span className="material-symbols-outlined" style={{ verticalAlign: 'middle', marginRight: '8px', color: 'var(--color-gold-metal)' }}>calendar_month</span> {t("eventsTasks.form.time")}: <strong>{formatEventRange(selectedEvent, t)}</strong></span>
        <span><span className="material-symbols-outlined" style={{ verticalAlign: 'middle', marginRight: '8px', color: 'var(--color-gold-metal)' }}>assignment</span> {t("eventsTasks.status.assigned")}: <strong>{t("eventsTasks.stats.totalTasks", { count: selectedTasks.length })}</strong></span>
        <span><span className="material-symbols-outlined" style={{ verticalAlign: 'middle', marginRight: '8px', color: 'var(--color-gold-metal)' }}>auto_awesome</span> {t("eventsTasks.placeholders.aiPending")}: <strong>{t("eventsTasks.stats.aiSuggestions", { count: aiTaskTotal })}</strong></span>
      </div>

      <div className="event-workspace-grid">
        <AiTaskPanel
          t={t} ai={ai} members={members} bulkAssigning={bulkAssigning}
          submitSingleAiTaskSuggestion={submitSingleAiTaskSuggestion} VoiceRecorder={VoiceRecorder}
        />

        <div className="event-assigned-column">
          <TaskList title={t("eventsTasks.placeholders.eventTasksTitle")} tasks={selectedTasks} canManage onUpdateTask={updateAssignedTask} onDeleteTask={deleteAssignedTask} savingTaskId={savingTaskId} />
        </div>
      </div>

      {forms.showEditEventModal && <EditEventDialog t={t} selectedEvent={selectedEvent} {...forms} {...eventActions} />}
      {forms.showAssignTaskModal && (
        <AssignTaskDialog
          t={t} selectedEvent={selectedEvent} {...forms} members={members} submitTask={taskActions.submitTask}
        />
      )}
    </>
  );
}
