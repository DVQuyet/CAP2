import { useTranslation } from "react-i18next";
import LoadingState from "../../../shared/components/LoadingState";
import ErrorState from "../../../shared/components/ErrorState";
import UpcomingAnniversaries from "../components/UpcomingAnniversaries";
import { DashboardHero, DashboardStats } from "../components/DashboardOverview";
import {
  DashboardTasks, DashboardReminders, DashboardPosts, DashboardChat, DashboardNotifications,
} from "../components/DashboardPanels";
import useMemberDashboard from "../hooks/useMemberDashboard.js";
import "./MemberDashboard.css";

export default function MemberDashboard() {
  const { t } = useTranslation();
  const {
    dashboard, loading, loadError, loadDashboard, shownError, notice,
    profile, clan, stats, tasks, reminders, posts, notifications,
    savingTaskId, handleTaskStatus, reminderForm, setReminderForm, savingReminder, handleCreateReminder,
    chat, chatListRef, chatInput, setChatInput, sendingChat, handleSendChat,
  } = useMemberDashboard(t);

  if (!dashboard && loading) {
    return (
      <div className="member-portal-page">
        <section className="member-panel">
          <LoadingState variant="cards" />
        </section>
      </div>
    );
  }

  if (!dashboard && loadError) {
    return (
      <div className="member-portal-page">
        <section className="member-panel">
          <ErrorState error={loadError} onRetry={loadDashboard} />
        </section>
      </div>
    );
  }

  return (
    <div className="member-portal-page">
      {(shownError || notice) && (
        <div className={`member-alert ${shownError ? "is-error" : "is-success"}`}>
          {shownError || notice}
        </div>
      )}

      <DashboardHero t={t} profile={profile} clan={clan} />
      <UpcomingAnniversaries />
      <DashboardStats t={t} stats={stats} />

      <div className="member-content-grid">
        <DashboardTasks t={t} tasks={tasks} savingTaskId={savingTaskId} handleTaskStatus={handleTaskStatus} />
        <DashboardReminders
          t={t}
          reminders={reminders}
          reminderForm={reminderForm}
          setReminderForm={setReminderForm}
          savingReminder={savingReminder}
          handleCreateReminder={handleCreateReminder}
        />
      </div>

      <div className="member-content-grid">
        <DashboardPosts t={t} posts={posts} />
        <DashboardChat
          t={t}
          chat={chat}
          chatListRef={chatListRef}
          chatInput={chatInput}
          setChatInput={setChatInput}
          sendingChat={sendingChat}
          handleSendChat={handleSendChat}
        />
      </div>

      <DashboardNotifications t={t} notifications={notifications} />
    </div>
  );
}
