import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { apiRequest } from "../services/api";
import { onSocketEvent } from "../services/socket";
import { formatDateTimeVN } from "../shared/utils/dateFormat";
import { appendPage, nextCursorOf, refreshHead } from "../shared/utils/pagination";
import LoadingState from "../shared/components/LoadingState";
import EmptyState from "../shared/components/EmptyState";
import ErrorState from "../shared/components/ErrorState";
import { normalizeLegacyTaskLink } from "../features/events-tasks/utils/taskLinks";
import "./NotificationBell.css";

function normalizeLink(linkUrl, role) {
  if (!linkUrl) return role === "manager" ? "/manager/dashboard" : "/user/dashboard";
  return normalizeLegacyTaskLink(linkUrl);
}

function formatTime(value) {
  if (!value) return "";
  return formatDateTimeVN(value);
}

function normalizeRealtimeNotification(notification, t) {
  return {
    id: notification.id || `realtime-${Date.now()}`,
    title: notification.title || t("shared.notification.new"),
    message: notification.message || t("shared.notification.defaultMessage"),
    link_url: notification.link_url || notification.linkUrl || null,
    is_read: Number(notification.is_read ?? notification.isRead ?? 0),
    created_at: notification.created_at || notification.createdAt || new Date().toISOString(),
    ...notification,
  };
}

const NOTIFICATION_POLL_INTERVAL_MS = 30000;
const NOTIFICATION_VISIBLE_STEP = 12;
const NOTIFICATION_LOAD_MORE_LIMIT = 20;

function useNotificationPanel(open, setOpen, wrapperRef, buttonRef) {
  useLayoutEffect(() => {
    if (!open) return;
    const wrapper = wrapperRef.current;
    const row = wrapper.parentElement;
    const positionPanel = () => {
      const top = Math.max(12, Math.ceil(row.getBoundingClientRect().bottom) + 12);
      wrapper.style.setProperty("--notification-top", `${top}px`);
    };
    const onPointerDown = (event) => {
      if (!wrapper.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    };

    positionPanel();
    const observer = new ResizeObserver(positionPanel);
    observer.observe(wrapper.closest("header") || row);
    window.addEventListener("scroll", positionPanel, { passive: true });
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", positionPanel);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open, setOpen, wrapperRef, buttonRef]);
}

export default function NotificationBell({ role = "member", buttonClassName = "" }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const wrapperRef = useRef(null);
  const buttonRef = useRef(null);
  const [open, setOpen] = useState(false);
  useNotificationPanel(open, setOpen, wrapperRef, buttonRef);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [nextBeforeId, setNextBeforeId] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [visibleCount, setVisibleCount] = useState(NOTIFICATION_VISIBLE_STEP);
  // Đã tải thêm trang cũ: polling chỉ làm mới đầu danh sách, không đặt lại con trỏ.
  const loadedMoreRef = useRef(false);
  // Id đã thấy, để thông báo realtime gửi lặp không cộng huy hiệu hai lần.
  const knownIdsRef = useRef(new Set());

  const visibleNotifications = useMemo(() => notifications.slice(0, visibleCount), [notifications, visibleCount]);
  const hasHiddenLoaded = notifications.length > visibleCount;

  const loadNotifications = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const data = await apiRequest("/api/member/notifications");
      const items = Array.isArray(data.notifications) ? data.notifications : [];
      setNotifications((current) => refreshHead(current, items));
      if (!loadedMoreRef.current) setNextBeforeId(nextCursorOf(data));
      setUnreadCount(Number(data.unread_count ?? items.filter((item) => Number(item.is_read) === 0).length));
    } catch (error) {
      // Giữ danh sách và số chưa đọc đang có; lượt hỏi sau thành công sẽ tự cập nhật.
      setLoadError(error || new Error("load failed"));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMoreNotifications = async () => {
    // Còn mục đã tải nhưng chưa hiện thì hiện thêm trước, hết mới gọi API.
    if (hasHiddenLoaded) {
      setVisibleCount((count) => count + NOTIFICATION_VISIBLE_STEP);
      return;
    }
    if (!nextBeforeId || loadingMore) return;
    try {
      setLoadingMore(true);
      const data = await apiRequest(`/api/member/notifications?limit=${NOTIFICATION_LOAD_MORE_LIMIT}&before_id=${nextBeforeId}`);
      const items = Array.isArray(data.notifications) ? data.notifications : [];
      loadedMoreRef.current = true;
      setNotifications((current) => appendPage(current, items));
      setNextBeforeId(nextCursorOf(data));
      setVisibleCount((count) => count + NOTIFICATION_VISIBLE_STEP);
    } catch (error) {
      // Giữ nguyên danh sách hiện có; người dùng có thể bấm lại.
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    const loadWhenVisible = () => {
      if (document.visibilityState !== "visible") return;
      loadNotifications();
    };

    loadWhenVisible();
    const timer = window.setInterval(loadWhenVisible, NOTIFICATION_POLL_INTERVAL_MS);
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        loadNotifications();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [loadNotifications]);

  useEffect(() => {
    notifications.forEach((item) => knownIdsRef.current.add(String(item.id)));
  }, [notifications]);

  useEffect(() => {
    const cleanupNewNotification = onSocketEvent("new_notification", (notification) => {
      const normalizedNotification = normalizeRealtimeNotification(notification, t);
      const id = String(normalizedNotification.id);
      if (knownIdsRef.current.has(id)) return;
      knownIdsRef.current.add(id);

      setNotifications((items) => (items.some((item) => String(item.id) === id) ? items : [normalizedNotification, ...items]));
      if (Number(normalizedNotification.is_read) === 0) {
        setUnreadCount((count) => Number(count || 0) + 1);
      }
    });

    return cleanupNewNotification;
  }, [t]);

  const markAllRead = async () => {
    try {
      await apiRequest("/api/member/notifications/read-all", { method: "PATCH" });
      setNotifications((items) => items.map((item) => ({ ...item, is_read: 1 })));
      setUnreadCount(0);
    } catch (error) {
      await loadNotifications();
    }
  };

  const openNotification = async (item) => {
    if (!item) return;
    if (Number(item.is_read) === 0) {
      setNotifications((items) => items.map((current) => (current.id === item.id ? { ...current, is_read: 1 } : current)));
      setUnreadCount((count) => Math.max(0, count - 1));
      try {
        await apiRequest(`/api/member/notifications/${item.id}/read`, { method: "PATCH" });
      } catch (error) {
        loadNotifications();
      }
    }

    setOpen(false);
    navigate(normalizeLink(item.link_url, role));
  };

  return (
    <div className="notification-bell" ref={wrapperRef} data-no-translate="true">
      <button
        ref={buttonRef}
        type="button"
        className={`notification-bell-button ${buttonClassName}`.trim()}
        title={t("shared.notification.title")}
        aria-label={`${t("shared.notification.title")}${unreadCount > 0 ? `, ${t("shared.notification.unread", { count: unreadCount })}` : ""}`}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="material-symbols-outlined">notifications</span>
        {unreadCount > 0 && <span className="notification-badge">{unreadCount > 9 ? "9+" : unreadCount}</span>}
      </button>

      {open && (
        <div className="notification-panel" role="menu">
          <div className="notification-head">
            <div>
              <strong>{t("shared.notification.title")}</strong>
              <span>{unreadCount > 0 ? t("shared.notification.unread", { count: unreadCount }) : t("shared.notification.noneNew")}</span>
            </div>
            {unreadCount > 0 && (
              <button type="button" onClick={markAllRead}>
                {t("shared.notification.markAllRead")}
              </button>
            )}
          </div>

          <div className="notification-list">
            {loading && visibleNotifications.length === 0 && <LoadingState variant="rows" count={3} />}
            {!loading && loadError && visibleNotifications.length === 0 && <ErrorState error={loadError} onRetry={loadNotifications} />}
            {!loading && !loadError && visibleNotifications.length === 0 && (
              <EmptyState icon="notifications_none" title={t("shared.notification.empty")} />
            )}
            {visibleNotifications.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`notification-item ${Number(item.is_read) === 0 ? "unread" : ""}`}
                onClick={() => openNotification(item)}
              >
                <span className="notification-item-dot" />
                <span className="notification-item-body">
                  <strong>{item.title || t("shared.notification.new")}</strong>
                  <span>{item.message || t("shared.notification.defaultMessage")}</span>
                  <small>{formatTime(item.created_at)}</small>
                </span>
              </button>
            ))}
            {(hasHiddenLoaded || nextBeforeId) && (
              <button type="button" className="notification-load-more" onClick={loadMoreNotifications} disabled={loadingMore}>
                {loadingMore ? t("common.loading") : t("shared.notification.loadMore")}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
