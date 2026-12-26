import { useCallback, useEffect, useMemo, useState } from "react";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { createMemberReminder, getGeneralPosts, getMemberDashboard, updateMemberTaskStatus } from "../../../api/memberService";
import { getSocket } from "../../../services/socket";
import { vietnamDateToIso } from "../../../shared/utils/dateFormat";
import useAsyncData from "../../../shared/hooks/useAsyncData.js";

const DASHBOARD_POLL_INTERVAL_MS = 60000;
const EMPTY_LIST = [];

// Bảng tin lỗi thì bỏ qua; chỉ lỗi bảng điều khiển mới tính là lỗi tải.
async function loadDashboardData() {
  const [dashResult, postResult] = await Promise.allSettled([
    getMemberDashboard(),
    getGeneralPosts(),
  ]);
  if (dashResult.status === "rejected") throw dashResult.reason;
  return {
    dashboard: dashResult.value,
    posts: postResult.status === "fulfilled" ? postResult.value.posts || [] : EMPTY_LIST,
  };
}

function useDashboardRefresh(loadDashboard) {
  useEffect(() => {
    let timer = null;
    let cleanup = null;

    const attachSocketListener = () => {
      const socket = getSocket();

      if (!socket) {
        return false;
      }

      const handleTaskAssigned = () => {
        loadDashboard();
      };

      const handleNewNotification = () => {
        loadDashboard();
      };

      socket.on("task_assigned", handleTaskAssigned);
      socket.on("new_notification", handleNewNotification);

      cleanup = () => {
        socket.off("task_assigned", handleTaskAssigned);
        socket.off("new_notification", handleNewNotification);
      };

      return true;
    };

    if (!attachSocketListener()) {
      timer = window.setInterval(() => {
        if (attachSocketListener()) {
          window.clearInterval(timer);
        }
      }, 500);
    }

    return () => {
      if (timer) {
        window.clearInterval(timer);
      }

      if (cleanup) {
        cleanup();
      }
    };
  }, [loadDashboard]);

  useEffect(() => {
    const loadWhenVisible = () => {
      if (document.visibilityState !== "visible") return;
      loadDashboard();
    };

    const timer = window.setInterval(loadWhenVisible, DASHBOARD_POLL_INTERVAL_MS);
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        loadDashboard();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [loadDashboard]);
}

function useDashboardStats(profile, treeMembers, tasks, notifications, t) {
  return useMemo(() => {
    const generations = new Set(
      treeMembers
        .map((m) => Number(m.generation))
        .filter((generation) => Number.isFinite(generation) && generation > 0),
    );
    const openTasks = tasks.filter((task) => task.status !== "completed").length;
    const unreadNotifications = notifications.filter((item) => !item.is_read).length;
    const profileFields = [
      profile.surname,
      profile.first_name,
      profile.email,
      profile.hometown,
      profile.generation,
      profile.bio,
      profile.avatar_url,
    ];
    const completeFields = profileFields.filter((value) => value !== null && value !== undefined && String(value).trim() !== "").length;

    return [
      {
        label: t("member.dashboard.stats.treeMembers"),
        value: treeMembers.length,
        icon: "groups",
        tone: "green",
      },
      {
        label: t("member.dashboard.stats.generations"),
        value: generations.size || 0,
        icon: "account_tree",
        tone: "gold",
      },
      {
        label: t("member.dashboard.stats.openTasks"),
        value: openTasks,
        icon: "assignment",
        tone: "blue",
      },
      {
        label: t("member.dashboard.stats.profileComplete"),
        value: `${Math.round((completeFields / profileFields.length) * 100)}%`,
        icon: "badge",
        tone: "red",
      },
      {
        label: t("member.dashboard.stats.unreadNotifications"),
        value: unreadNotifications,
        icon: "notifications",
        tone: "violet",
      },
    ];
  }, [notifications, profile, tasks, treeMembers, t]);
}

function useDashboardTasks(loadDashboard, setError, setNotice, t) {
  const [savingTaskId, setSavingTaskId] = useState(null);

  const handleTaskStatus = useCallback(async (taskId, status) => {
    setSavingTaskId(taskId);
    setError("");
    setNotice("");
    try {
      await updateMemberTaskStatus(taskId, status);
      setNotice(status === "completed" ? t("member.dashboard.messages.taskUpdateSuccess") : t("member.dashboard.messages.taskUpdateGeneralSuccess"));
      loadDashboard();
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
    } finally {
      setSavingTaskId(null);
    }
  }, [loadDashboard, setError, setNotice, t]);

  return { savingTaskId, handleTaskStatus };
}

function useDashboardReminders(loadDashboard, setError, setNotice, t) {
  const [reminderForm, setReminderForm] = useState({ title: "", date: "", note: "" });
  const [savingReminder, setSavingReminder] = useState(false);

  const handleCreateReminder = useCallback(async (event) => {
    event.preventDefault();
    if (!reminderForm.title.trim() || !reminderForm.date) {
      setError(t("member.dashboard.messages.reminderRequired"));
      return;
    }

    setSavingReminder(true);
    setError("");
    setNotice("");
    try {
      await createMemberReminder({
        title: reminderForm.title.trim(),
        date: vietnamDateToIso(reminderForm.date) || null,
        note: reminderForm.note.trim(),
      });
      setReminderForm((current) => (current === reminderForm ? { title: "", date: "", note: "" } : current)); // gõ thêm khi đang lưu thì giữ
      setNotice(t("member.dashboard.messages.reminderSuccess"));
      loadDashboard();
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
    } finally {
      setSavingReminder(false);
    }
  }, [reminderForm, loadDashboard, setError, setNotice, t]);

  return { reminderForm, setReminderForm, savingReminder, handleCreateReminder };
}

export default function useMemberDashboard(t) {
  const { data, loading, error: loadError, reload: loadDashboard } = useAsyncData(loadDashboardData);
  const dashboard = data?.dashboard ?? null;
  const posts = data?.posts ?? EMPTY_LIST;
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useDashboardRefresh(loadDashboard);

  const profile = useMemo(() => dashboard?.profile || {}, [dashboard]);
  const clan = useMemo(() => dashboard?.clan || {}, [dashboard]);
  const treeMembers = useMemo(() => dashboard?.treeMembers || [], [dashboard]);
  const tasks = useMemo(() => dashboard?.assignedTasks || [], [dashboard]);
  const reminders = dashboard?.reminders || EMPTY_LIST;
  const notifications = useMemo(() => dashboard?.notifications || [], [dashboard]);
  const stats = useDashboardStats(profile, treeMembers, tasks, notifications, t);
  const taskActions = useDashboardTasks(loadDashboard, setError, setNotice, t);
  const reminderActions = useDashboardReminders(loadDashboard, setError, setNotice, t);

  // Tải nền lỗi khi đã có dữ liệu thì chỉ báo nhẹ, không thay cả trang bằng màn hình lỗi.
  const shownError = error || (loadError ? friendlyErrorMessage(loadError, t) : "");

  return {
    dashboard, loading, loadError, loadDashboard, shownError, notice,
    profile, clan, stats, tasks, reminders, posts, notifications,
    ...taskActions, ...reminderActions,
  };
}
