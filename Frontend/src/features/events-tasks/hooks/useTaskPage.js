import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { onSocketEvent } from "../../../services/socket";
import useAsyncData from "../../../shared/hooks/useAsyncData.js";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { appendEventPage, EVENTS_PAGE_SIZE } from "../model/eventWindow.js";
import { EMPTY_TASK_PAGE, fetchTaskEvents, loadTaskPageData } from "../model/taskPageData.js";

// Dữ liệu trang nhiệm vụ. Tải lại (sau khi lưu hoặc qua socket) chạy nền: giữ trang đang xem,
// số sự kiện đã "Tải thêm" và sự kiện đang chọn.
export default function useTaskPage({ role, clanId, selectedEventId, onError }) {
  const { t } = useTranslation();
  const isAdmin = role === "admin";
  const isMember = role === "member";
  const scope = `${role}|${clanId || ""}`;
  const windowRef = useRef({ count: 0, keepId: "" });
  const [loadingMoreEvents, setLoadingMoreEvents] = useState(false);

  const loadPage = useCallback(async () => {
    const page = await loadTaskPageData({ isAdmin, isMember, clanId, getWindow: () => windowRef.current });
    return { ...page, scope };
  }, [isAdmin, isMember, clanId, scope]);
  const { data, loading, error, reload, setData } = useAsyncData(loadPage, { initialData: EMPTY_TASK_PAGE });

  const ready = data.scope === scope;
  const { events, eventsNextBeforeId } = data;
  useEffect(() => {
    const loaded = ready ? events : [];
    // Thành viên mở nhiệm vụ từ liên kết có thể chọn sự kiện chưa tải; khi đó không tìm thêm.
    const keep = !isMember || loaded.some((event) => String(event.id) === String(selectedEventId));
    windowRef.current = { count: loaded.length, keepId: keep ? selectedEventId : "" };
  }, [ready, events, selectedEventId, isMember]);

  // Tải lại nền thất bại: giữ dữ liệu cũ, chỉ báo lỗi.
  const backgroundError = ready ? error : null;
  useEffect(() => {
    if (backgroundError) onError(friendlyErrorMessage(backgroundError, t));
  }, [backgroundError, onError, t]);

  useEffect(
    () => onSocketEvent(isMember ? "task_assigned" : "task_status_updated", reload),
    [isMember, reload],
  );

  const loadMoreEvents = useCallback(async () => {
    if (!eventsNextBeforeId || loadingMoreEvents) return;
    setLoadingMoreEvents(true);
    try {
      const more = await fetchTaskEvents({ isAdmin, isMember, clanId }, { limit: EVENTS_PAGE_SIZE, beforeId: eventsNextBeforeId });
      setData((page) => (page.scope === scope ? appendEventPage(page, more) : page));
    } catch (err) {
      onError(friendlyErrorMessage(err, t));
    } finally {
      setLoadingMoreEvents(false);
    }
  }, [eventsNextBeforeId, loadingMoreEvents, isAdmin, isMember, clanId, scope, setData, onError, t]);

  return {
    pageData: data,
    loading: loading && !ready,
    refreshing: loading,
    loadError: ready ? null : error,
    reload,
    loadingMoreEvents,
    loadMoreEvents,
  };
}
