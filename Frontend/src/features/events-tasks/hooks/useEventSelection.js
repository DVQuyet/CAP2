import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { filterEvents, findEvent, findLinkedTask, summarizeTasks, tasksForEvent } from "../model/taskView.js";
import useTaskPage from "./useTaskPage.js";

function useEventFilters(events) {
  const [searchTerm, setSearchTerm] = useState("");
  const [showArchive, setShowArchive] = useState(false);
  const [archiveSearch, setArchiveSearch] = useState("");
  const filteredEvents = useMemo(() => filterEvents(events, searchTerm), [events, searchTerm]);
  const activeFilteredEvents = useMemo(
    () => filteredEvents.filter((event) => event.status !== "ended"),
    [filteredEvents]
  );

  const archivedEvents = useMemo(
    () => events.filter((event) => event.status === "ended"),
    [events]
  );
  const filteredArchivedEvents = useMemo(
    () => filterEvents(archivedEvents, archiveSearch),
    [archivedEvents, archiveSearch]
  );
  return {
    searchTerm, setSearchTerm, showArchive, setShowArchive, archiveSearch, setArchiveSearch,
    activeFilteredEvents, archivedEvents, filteredArchivedEvents,
  };
}

function useLinkedTask(isMember, tasks, setSelectedEventId) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [handledTaskLink, setHandledTaskLink] = useState(null);
  // Mở từ liên kết ?taskId=: chọn sự kiện của nhiệm vụ lúc render, effect chỉ xoá tham số khỏi URL.
  const linkedTaskId = isMember ? searchParams.get("taskId") : null;
  const linkedTask = findLinkedTask(tasks, linkedTaskId);
  const linkedEventReady = Boolean(linkedTask?.event_id);
  if (linkedEventReady && handledTaskLink !== linkedTaskId) {
    setHandledTaskLink(linkedTaskId);
    setSelectedEventId(linkedTask.event_id);
  }
  useEffect(() => {
    if (!linkedEventReady) return;
    searchParams.delete("taskId");
    setSearchParams(searchParams, { replace: true });
  }, [linkedEventReady, searchParams, setSearchParams]);
}

export default function useEventSelection({ role, clanId, t, setError, setMessage, setAiTaskSuggestions }) {
  const navigate = useNavigate();
  const [selectedEventId, setSelectedEventId] = useState("");
  const { pageData, loading, refreshing, loadError, reload: loadData, loadingMoreEvents, loadMoreEvents } = useTaskPage({
    role, clanId, selectedEventId, onError: setError,
  });
  const { clans, clan, members, tasks, events, eventsNextBeforeId } = pageData;
  const isAdmin = role === "admin";
  const isManager = role === "manager";
  const isMember = role === "member";
  const canAssign = isManager || (isAdmin && clanId);
  const stats = useMemo(() => summarizeTasks(tasks), [tasks]);
  const filters = useEventFilters(events);
  const selectedEvent = useMemo(() => findEvent(events, selectedEventId), [events, selectedEventId]);
  const selectedTasks = useMemo(() => tasksForEvent(tasks, selectedEventId), [tasks, selectedEventId]);
  const adminClanTasksPath = useMemo(() => {
    const targetClanId = clanId || selectedEvent?.clan_id || clan?.id || clan?.clan_id;
    return targetClanId ? `/dashboard/tasks/clan/${targetClanId}` : "/dashboard/tasks";
  }, [clan?.clan_id, clan?.id, clanId, selectedEvent?.clan_id]);
  const eventListPath = isAdmin ? adminClanTasksPath : "/manager/tasks";
  const eventListLabel = isAdmin ? t("eventsTasks.admin.title") : t("eventsTasks.manager.title");
  const returnToEventList = useCallback(() => {
    setSelectedEventId("");
    setAiTaskSuggestions([]);
    setMessage("");
    setError("");
    navigate(eventListPath);
  }, [eventListPath, navigate, setError, setMessage, setAiTaskSuggestions]);

  useLinkedTask(isMember, tasks, setSelectedEventId);

  // Sự kiện đang chọn không còn trong danh sách thì bỏ chọn (chỉnh state lúc render); đang tải lại thì chờ kết quả.
  if (canAssign && !refreshing && selectedEventId && !events.some((event) => String(event.id) === String(selectedEventId))) {
    setSelectedEventId("");
  }

  const openEvent = (eventId) => {
    setSelectedEventId(String(eventId));
    setAiTaskSuggestions([]);
    setMessage("");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return {
    isAdmin, isMember, navigate, clans, clan, members, tasks, events, stats,
    loading, loadError, loadData, eventsNextBeforeId, loadingMoreEvents, loadMoreEvents,
    selectedEventId, setSelectedEventId, selectedEvent, selectedTasks,
    eventListLabel, returnToEventList, openEvent, ...filters,
  };
}
