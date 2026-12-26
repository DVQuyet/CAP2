import { buttonLikeProps } from "../../../shared/utils/a11yClick";
import { eventStatusLabel, formatEventRange } from "../model/taskView.js";
import TaskList from "./TaskList";

export function TaskToast({ t, toast, setToast }) {
  return (
    <div className={`premium-glass-toast ${toast.type} ${toast.show ? "show" : ""}`}>
        <div className="toast-content">
            <span className="material-symbols-outlined toast-icon">
                {toast.type === "success" ? "check_circle" : "warning"}
            </span>
            <span className="toast-msg">{toast.message}</span>
        </div>
        <button aria-label={t("common.close")} onClick={() => setToast(prev => ({ ...prev, show: false }))} className="toast-close">
            <span className="material-symbols-outlined">close</span>
        </button>
    </div>
  );
}

export function LoadMoreEvents({ t, loadMoreEvents, loadingMoreEvents }) {
  return (
    <button
      type="button"
      className="task-load-more"
      onClick={loadMoreEvents}
      disabled={loadingMoreEvents}
      style={{ margin: "12px auto", padding: "10px 20px", cursor: "pointer", display: "block" }}
    >
      {loadingMoreEvents ? t("common.loading") : t("eventsTasks.loadMoreEvents")}
    </button>
  );
}

export function ClanFolders({ t, clans, navigate, toast, setToast }) {
  return (
    <>
      <header className="page-header page-heading-on-dark">
        <h1>{t("eventsTasks.admin.title")}</h1>
      </header>

      <div className="clan-folder-grid">
        {clans.map((item) => (
          <div {...buttonLikeProps} key={item.id} className="clan-folder-card" onClick={() => navigate(`/dashboard/tasks/clan/${item.id}`)}>
            <div className="folder-icon">
              <span className="material-symbols-outlined">folder_managed</span>
              <span className="count-badge">{item.task_count || 0}</span>
            </div>
            <div className="folder-info">
              <h3>{item.clan_name}</h3>
              <p>{item.owner_name || t("eventsTasks.placeholders.noManager")}</p>
            </div>
          </div>
        ))}
      </div>
      {!clans.length && (
          <div className="premium-dark-glass">
              <div className="empty-state">
                  <span className="material-symbols-outlined">event_busy</span>
                  <p>{t("eventsTasks.placeholders.noClanFound")}</p>
              </div>
          </div>
      )}
      <TaskToast t={t} toast={toast} setToast={setToast} />
    </>
  );
}

function MemberEvents({ events, t, setSelectedEventId }) {
  return (
    <div className="manager-event-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1.5rem' }}>
      {events.map((event) => {
        const myTaskCount = Number(event.my_task_count || 0);
        const myCompletedTaskCount = Number(event.my_completed_task_count || 0);
        const openTasks = Math.max(myTaskCount - myCompletedTaskCount, 0);

        return (
          <button
            key={event.id}
            type="button"
            className={`manager-event-card clan-folder-card ${openTasks > 0 ? 'is-assigned-glow' : ''}`}
            onClick={() => setSelectedEventId(event.id)}
            style={{ width: '100%', minHeight: 'auto', padding: '1.5rem', textAlign: 'left', alignItems: 'flex-start' }}
          >
            <div className="folder-icon" style={{ width: '60px', height: '60px', marginBottom: '1rem' }}>
              <span className="material-symbols-outlined" style={{ fontSize: '2rem' }}>event_note</span>
              {openTasks > 0 && <span className="count-badge" style={{ background: 'var(--color-gold-metal)', border: 'none' }}>{openTasks}</span>}
            </div>
            <div className="folder-info" style={{ textAlign: 'left' }}>
              <h3 style={{ fontSize: '1.1rem', marginBottom: '0.25rem' }}>{event.title}</h3>
              <p style={{ fontSize: '0.8rem' }}>{formatEventRange(event, t)}</p>
              <span className={`status-badge ${event.status === 'ongoing' ? 'approved' : 'pending'}`} style={{ marginTop: '0.5rem', scale: '0.8', originX: 0 }}>
                  {eventStatusLabel(event.status, t)}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}

export function MemberTasks({
  t, message, error, stats, events, selectedEventId, setSelectedEventId, selectedEvent,
  selectedTasks, tasks, savingTaskId, updateTaskStatus, eventsNextBeforeId, loadMoreEvents, loadingMoreEvents,
}) {
  return (
    <>
      <header className="page-header page-heading-on-dark">
        <h1>{t("eventsTasks.member.title")}</h1>
      </header>
      {message && <div className="task-alert is-success">{message}</div>}
      {error && <div className="task-alert is-error">{error}</div>}
      <div className="premium-dark-glass" style={{ marginBottom: '1.5rem' }}>
          <div className="task-stats" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '1rem' }}>
              <div className="task-stat"><span className="material-symbols-outlined">assignment</span><strong>{stats.total}</strong><small>{t("eventsTasks.stats.total")}</small></div>
              <div className="task-stat"><span className="material-symbols-outlined">pending_actions</span><strong>{stats.open}</strong><small>{t("eventsTasks.stats.open")}</small></div>
              <div className="task-stat"><span className="material-symbols-outlined">sync</span><strong>{stats.inProgress}</strong><small>{t("eventsTasks.stats.inProgressLabel")}</small></div>
              <div className="task-stat"><span className="material-symbols-outlined">task_alt</span><strong>{stats.completed}</strong><small>{t("eventsTasks.stats.completedLabel")}</small></div>
          </div>
      </div>

      {events.length > 0 && <MemberEvents events={events} t={t} setSelectedEventId={setSelectedEventId} />}
      {eventsNextBeforeId && (
        <LoadMoreEvents t={t} loadMoreEvents={loadMoreEvents} loadingMoreEvents={loadingMoreEvents} />
      )}

      {selectedEventId && (
        <div className="task-modal-backdrop" role="presentation" onMouseDown={() => setSelectedEventId("")}>
          <div className="task-modal-card member-tasks-modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
            <div className="task-modal-head">
              <div className="task-card-title">
                <span className="material-symbols-outlined">assignment</span>
                <h2>{selectedEvent ? selectedEvent.title : t("eventsTasks.placeholders.eventTasks")}</h2>
              </div>
              <button className="task-icon-btn" type="button" onClick={() => setSelectedEventId("")} aria-label={t("common.close")}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="member-tasks-modal-body">
              <TaskList tasks={selectedTasks} isMember savingTaskId={savingTaskId} onUpdateStatus={updateTaskStatus} />
            </div>
          </div>
        </div>
      )}

      {!events.length && (
        <TaskList tasks={tasks} isMember savingTaskId={savingTaskId} onUpdateStatus={updateTaskStatus} />
      )}
    </>
  );
}
