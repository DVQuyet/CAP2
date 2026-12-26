import { Link } from "react-router-dom";
import { rowLikeProps } from "../../../shared/utils/a11yClick";
import { eventStatusClass, eventStatusLabel, formatEventRange } from "../model/taskView.js";
import { LoadMoreEvents, TaskToast } from "./TaskOverview";
import { CreateEventDialog } from "./EventDialogs";
import { AiEventDialog } from "./AiPrompts";

function EventToolbar({
  t, searchTerm, setSearchTerm, setShowAiEventModal, setShowArchive, archivedEvents, setAiTaskSuggestions, setShowCreateForm,
}) {
  return (
    <div className="event-toolbar event-toolbar-compact premium-dark-glass" style={{ marginBottom: '1.5rem', padding: '1.25rem' }}>
      <div className="event-search event-search-compact">
        <span className="material-symbols-outlined">search</span>
        <input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder={t("eventsTasks.placeholders.searchEvents")} />
      </div>
      <div className="event-toolbar-actions">
        <button className="task-btn task-btn-ghost" type="button" onClick={() => setShowAiEventModal(true)}>
          <span className="material-symbols-outlined">auto_awesome</span>
          {t("eventsTasks.actions.aiFillForm")}
        </button>
        <button className="task-btn task-btn-ghost" type="button" onClick={() => setShowArchive(true)}>
          <span className="material-symbols-outlined">inventory_2</span>
          {t("eventsTasks.actions.archive")} ({archivedEvents.length})
        </button>
        <button className="task-btn task-btn-primary" type="button" onClick={() => { setAiTaskSuggestions([]); setShowCreateForm(true); }}>
          <span className="material-symbols-outlined">add</span>
          {t("eventsTasks.actions.addEvent")}
        </button>
      </div>
    </div>
  );
}

function EventTable({ t, events, activeFilteredEvents, openEvent, eventsNextBeforeId, loadMoreEvents, loadingMoreEvents }) {
  return (
    <div className="premium-dark-glass event-list-panel">
      {activeFilteredEvents.length === 0 ? (
        <div className="empty-state">
          <span className="material-symbols-outlined">event_busy</span>
          <p>{events.length ? t("eventsTasks.placeholders.noActiveEventFound") : t("eventsTasks.placeholders.noEventFound")}</p>
        </div>
      ) : (
        <table className="premium-table ui-table-cards">
          <thead>
            <tr>
              <th>{t("eventsTasks.form.eventName")}</th>
              <th>{t("eventsTasks.form.time")}</th>
              <th>{t("eventsTasks.form.description")}</th>
              <th>{t("common.status.title")}</th>
              <th>{t("eventsTasks.stats.totalTasksLabel")}</th>
            </tr>
          </thead>
          <tbody>
            {activeFilteredEvents.map((event) => {
              const assignmentCount = Number(event.assignment_count || 0);
              const completedCount = Number(event.completed_assignment_count || 0);
              const openCount = Math.max(assignmentCount - completedCount, 0);
              return (
                <tr {...rowLikeProps} key={event.id} onClick={() => openEvent(event.id)} style={{ cursor: 'pointer' }}>
                  <td data-label={t("eventsTasks.form.eventName")}>
                    <div className="author-cell">
                      <div className="author-avatar"><span className="material-symbols-outlined" style={{ fontSize: '1.2rem' }}>event</span></div>
                      <span>{event.title}</span>
                    </div>
                  </td>
                  <td data-label={t("eventsTasks.form.time")} style={{ fontSize: '0.85rem' }}>{formatEventRange(event, t)}</td>
                  <td data-label={t("eventsTasks.form.description")}>
                    <div className="post-preview"><p>{event.description || t("eventsTasks.placeholders.noDescription")}</p></div>
                  </td>
                  <td data-label={t("common.status.title")}>
                    <span className={`status-badge ${event.status === 'ended' ? 'rejected' : event.status === 'ongoing' ? 'approved' : 'pending'}`}>
                      {eventStatusLabel(event.status, t)}
                    </span>
                  </td>
                  <td data-label={t("eventsTasks.stats.totalTasksLabel")}>
                    <div className="metric-badges">
                      <span className="metric-badge open" title={t("eventsTasks.stats.openTasks", { count: openCount })}>
                        <strong>{openCount}</strong> <small>{t("eventsTasks.stats.open")}</small>
                      </span>
                      <span className="metric-badge done" title={t("eventsTasks.stats.completed", { count: completedCount })}>
                        <strong>{completedCount}</strong> <small>{t("eventsTasks.stats.completedLabel")}</small>
                      </span>
                    </div>
                    <button type="button" className="task-btn task-btn-ghost ui-card-action">
                      {t("eventsTasks.actions.viewEvent")}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {eventsNextBeforeId && (
        <LoadMoreEvents t={t} loadMoreEvents={loadMoreEvents} loadingMoreEvents={loadingMoreEvents} />
      )}
    </div>
  );
}

function ArchiveDialog({ t, setShowArchive, archiveSearch, setArchiveSearch, filteredArchivedEvents, openEvent }) {
  return (
    <div className="task-modal-backdrop" role="presentation" onMouseDown={() => setShowArchive(false)}>
      <div className="task-modal-card archive-modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
        <div className="task-modal-head">
          <div className="task-card-title">
            <span className="material-symbols-outlined">inventory_2</span>
            <div>
              <h2>{t("eventsTasks.placeholders.archiveTitle")}</h2>
              <p>{t("eventsTasks.placeholders.archiveHelp")}</p>
            </div>
          </div>
          <button className="task-icon-btn" type="button" onClick={() => setShowArchive(false)} aria-label={t("eventsTasks.actions.closeArchive")}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <div className="event-search archive-search">
          <span className="material-symbols-outlined">search</span>
          <input value={archiveSearch} onChange={(event) => setArchiveSearch(event.target.value)} placeholder={t("eventsTasks.placeholders.searchArchive")} />
        </div>
        <div className="archive-event-list">
          {filteredArchivedEvents.map((event) => (
            <article className="archive-event-item" key={event.id}>
              <span className="manager-event-icon material-symbols-outlined">event_available</span>
              <div>
                <strong>{event.title}</strong>
                <small>{formatEventRange(event, t)}</small>
                {event.description && <p>{event.description}</p>}
              </div>
              <div className="archive-event-actions">
                <span className={`event-status-pill ${eventStatusClass(event.status)}`}>{eventStatusLabel(event.status, t)}</span>
                <button
                  className="task-btn task-btn-ghost archive-view-btn"
                  type="button"
                  onClick={() => { setShowArchive(false); openEvent(event.id); }}
                >
                  <span className="material-symbols-outlined">visibility</span>
                  {t("eventsTasks.actions.viewEvent")}
                </button>
              </div>
            </article>
          ))}
          {!filteredArchivedEvents.length && <div className="task-empty">{t("eventsTasks.placeholders.noArchivedFound")}</div>}
        </div>
      </div>
    </div>
  );
}

export default function EventList({ t, selection, feedback, ai, forms, submitEvent, VoiceRecorder }) {
  const { isAdmin, clan, showArchive } = selection;
  const { message, error, toast, setToast } = feedback;
  return (
    <>
      <header className="page-header page-heading-on-dark">
        {isAdmin && (
          <div className="breadcrumb-nav">
            <Link to="/dashboard/tasks">{t("eventsTasks.admin.title")}</Link>
            <span className="separator">/</span>
            <span className="active">{clan?.clan_name || t("eventsTasks.placeholders.clanDetail")}</span>
          </div>
        )}
        <h1>{isAdmin ? t("eventsTasks.admin.clanTasks", { clanName: clan?.clan_name || "" }) : t("eventsTasks.manager.title")}</h1>
      </header>
      {message && <div className="task-alert is-success">{message}</div>}
      {error && <div className="task-alert is-error" role="alert">{error}</div>}

      <EventToolbar
        t={t} {...selection} setShowAiEventModal={ai.setShowAiEventModal}
        setAiTaskSuggestions={ai.setAiTaskSuggestions} setShowCreateForm={forms.setShowCreateForm}
      />
      <EventTable t={t} {...selection} />
      <TaskToast t={t} toast={toast} setToast={setToast} />
      {ai.showAiEventModal && <AiEventDialog t={t} {...ai} error={error} VoiceRecorder={VoiceRecorder} />}
      {showArchive && <ArchiveDialog t={t} {...selection} />}
      {forms.showCreateForm && <CreateEventDialog t={t} {...forms} submitEvent={submitEvent} />}
    </>
  );
}
