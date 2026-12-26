import { Link } from "react-router-dom";
import DateInput from "../../../shared/components/DateInput";
import { formatDateTimeVN, formatDateVN } from "../../../shared/utils/dateFormat";
import { withMediaAccess } from "../../../shared/utils/media";
import { requestAssistantOpen } from "../../../shared/utils/assistantLauncher.js";
import { buildAssistantPrompts } from "../model/assistantPrompts.js";

function formatDate(value, t, withTime = false) {
  if (!value) return t("posts.card.notUpdated");
  return withTime ? formatDateTimeVN(value) : formatDateVN(value);
}

function getTaskLabel(status, t) {
  if (status === "completed") return t("member.dashboard.tasks.status.completed");
  if (status === "in_progress") return t("member.dashboard.tasks.status.inProgress");
  return t("member.dashboard.tasks.status.assigned");
}

export function DashboardTasks({ t, tasks, savingTaskId, handleTaskStatus }) {
  return (
    <section className="member-panel">
      <div className="member-panel-header">
        <div>
          <h2>{t("member.dashboard.tasks.title")}</h2>
          <p>{t("member.dashboard.tasks.subtitle")}</p>
        </div>
      </div>

      <div className="member-list">
        {tasks.length === 0 ? (
          <div className="member-empty">{t("member.dashboard.tasks.empty")}</div>
        ) : (
          tasks.map((task) => (
            <article className="member-task-card" key={task.id}>
              <div>
                <div className="member-row-title">{task.title}</div>
                {task.description && <p>{task.description}</p>}
                <div className="member-meta">
                  <span>{t("member.dashboard.tasks.manager", { name: task.manager_name || "Manager" })}</span>
                  <span>{t("member.dashboard.tasks.deadline", { date: formatDate(task.due_date, t) })}</span>
                  <span className={`member-status status-${task.status}`}>{getTaskLabel(task.status, t)}</span>
                </div>
              </div>
              {task.status !== "completed" && (
                <div className="member-task-actions">
                  <button
                    className="member-btn member-btn-ghost"
                    type="button"
                    disabled={savingTaskId === task.id || task.status === "in_progress"}
                    onClick={() => handleTaskStatus(task.id, "in_progress")}
                  >
                    {t("member.dashboard.tasks.actions.start")}
                  </button>
                  <button
                    className="member-btn member-btn-primary"
                    type="button"
                    disabled={savingTaskId === task.id}
                    onClick={() => handleTaskStatus(task.id, "completed")}
                  >
                    {t("member.dashboard.tasks.actions.complete")}
                  </button>
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </section>
  );
}

export function DashboardReminders({ t, reminders, reminderForm, setReminderForm, savingReminder, handleCreateReminder }) {
  return (
    <section className="member-panel">
      <div className="member-panel-header">
        <div>
          <h2>{t("member.dashboard.reminders.title")}</h2>
          <p>{t("member.dashboard.reminders.subtitle")}</p>
        </div>
      </div>

      <form className="member-reminder-form" onSubmit={handleCreateReminder}>
        <input
          value={reminderForm.title}
          onChange={(event) => setReminderForm((current) => ({ ...current, title: event.target.value }))}
          placeholder={t("member.dashboard.reminders.placeholderTitle")}
        />
        <DateInput
          value={reminderForm.date}
          onChange={(event) => setReminderForm((current) => ({ ...current, date: event.target.value }))}
        />
        <textarea
          value={reminderForm.note}
          onChange={(event) => setReminderForm((current) => ({ ...current, note: event.target.value }))}
          placeholder={t("member.dashboard.reminders.placeholderNote")}
          rows={3}
        />
        <button className="member-btn member-btn-primary" type="submit" disabled={savingReminder}>
          {t("member.dashboard.reminders.submit")}
        </button>
      </form>

      <div className="member-list compact">
        {reminders.slice(0, 5).map((reminder) => (
          <article className="member-mini-row" key={reminder.id}>
            <strong>{reminder.title}</strong>
            <span>{formatDate(reminder.event_date, t)}</span>
          </article>
        ))}
        {reminders.length === 0 && <div className="member-empty">{t("member.dashboard.reminders.empty")}</div>}
      </div>
    </section>
  );
}

export function DashboardPosts({ t, posts }) {
  return (
    <section className="member-panel">
      <div className="member-panel-header">
        <div>
          <h2>{t("member.dashboard.posts.title")}</h2>
          <p>{t("member.dashboard.posts.subtitle")}</p>
        </div>
        <Link to="/user/posts?compose=1" className="member-btn member-btn-ghost">
          {t("member.dashboard.posts.addPost")}
        </Link>
      </div>

      <div className="member-feed">
        {posts.slice(0, 3).map((post) => (
          <article className="member-post-card" key={post.id}>
            {post.image_url && <img src={withMediaAccess(post.image_url)} alt="" loading="lazy" decoding="async" />}
            <div>
              <strong>{post.author_name || t("posts.modal.detail.member")}</strong>
              <span>{formatDate(post.created_at, t, true)}</span>
              <p>{post.description || post.content || t("posts.card.imagePost")}</p>
            </div>
          </article>
        ))}
        {posts.length === 0 && <div className="member-empty">{t("member.dashboard.posts.empty")}</div>}
      </div>
    </section>
  );
}

// Một trợ lý duy nhất: ô này chỉ gợi ý câu hỏi rồi mở trợ lý nổi ở góc màn hình (qua sự kiện, không import feature ai-chat).
export function DashboardAssistant({ t }) {
  const prompts = buildAssistantPrompts(t);
  return (
    <section className="member-panel">
      <div className="member-panel-header">
        <div>
          <h2>{t("member.dashboard.aiChat.title")}</h2>
          <p>{t("member.dashboard.aiChat.subtitle")}</p>
        </div>
      </div>

      <div className="member-assistant">
        <p className="member-assistant-hint">{t("member.dashboard.aiChat.suggestionsLabel")}</p>
        <ul className="member-assistant-prompts">
          {prompts.map((prompt) => (
            <li key={prompt.id}>
              <button type="button" className="member-btn member-btn-ghost member-assistant-prompt" onClick={() => requestAssistantOpen(prompt.ask)}>
                {prompt.text}
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="member-btn member-btn-primary" onClick={() => requestAssistantOpen()}>
          {t("member.dashboard.aiChat.open")}
        </button>
      </div>
    </section>
  );
}

export function DashboardNotifications({ t, notifications }) {
  return (
    <section className="member-panel">
      <div className="member-panel-header">
        <div>
          <h2>{t("member.dashboard.notifications.title")}</h2>
          <p>{t("member.dashboard.notifications.subtitle")}</p>
        </div>
      </div>
      <div className="member-list compact">
        {notifications.slice(0, 8).map((item) => (
          <article className="member-mini-row" key={item.id}>
            <strong>{item.title || t("member.dashboard.notifications.defaultTitle")}</strong>
            <span>{item.message}</span>
            <small>{formatDate(item.created_at, t, true)}</small>
          </article>
        ))}
        {notifications.length === 0 && <div className="member-empty">{t("member.dashboard.notifications.empty")}</div>}
      </div>
    </section>
  );
}
