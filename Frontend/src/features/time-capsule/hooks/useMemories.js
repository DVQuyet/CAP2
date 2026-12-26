import { useCallback, useState } from "react";
import { apiRequest } from "../../../services/api";
import { deleteMemory } from "../../../api/memberService";
import { appendPage, nextCursorOf } from "../../../shared/utils/pagination";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { applySavedEdit, isAwaitingReview } from "../../../shared/utils/contentReview.js";
import { notify } from "../../../shared/utils/toast";
import useAsyncData from "../../../shared/hooks/useAsyncData.js";

// Số kỉ niệm mỗi lần tải; "Tải thêm" lấy trang cũ hơn.
const MEMORIES_PAGE_SIZE = 30;
const EMPTY_PAGE = { memories: [], nextBeforeId: null };

async function loadReaderOptions() {
  const result = await apiRequest("/api/member/memories/reader-options");
  return result.readers || [];
}

async function loadFirstMemoryPage() {
  const result = await apiRequest(`/api/member/memories?includeOwnPending=1&limit=${MEMORIES_PAGE_SIZE}`);
  return { memories: result.memories || [], nextBeforeId: nextCursorOf(result) };
}

export default function useMemories(t, confirm) {
  const { data: memoryPage, loading, error: loadError, reload: loadMemories, setData: setMemoryPage } = useAsyncData(
    loadFirstMemoryPage,
    { initialData: EMPTY_PAGE },
  );
  const { memories, nextBeforeId } = memoryPage;
  const setMemories = useCallback(
    (update) => setMemoryPage((page) => ({ ...page, memories: update(page.memories) })),
    [setMemoryPage],
  );
  const [loadingMore, setLoadingMore] = useState(false);
  const readers = useAsyncData(loadReaderOptions, { initialData: [] });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [editingMemory, setEditingMemory] = useState(null);

  const loadMoreMemories = useCallback(async () => {
    if (!nextBeforeId || loadingMore) return;
    setLoadingMore(true);
    try {
      const result = await apiRequest(`/api/member/memories?includeOwnPending=1&limit=${MEMORIES_PAGE_SIZE}&before_id=${nextBeforeId}`);
      setMemoryPage((page) => ({
        memories: appendPage(page.memories, result.memories || []),
        nextBeforeId: nextCursorOf(result),
      }));
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
    } finally {
      setLoadingMore(false);
    }
  }, [nextBeforeId, loadingMore, setMemoryPage, t]);

  const handleDeleteMemory = async (memoryId) => {
    if (!await confirm({ message: t("timeCapsule.messages.confirmDelete"), tone: "danger" })) return;
    try {
      await deleteMemory(memoryId);
      setMemories((prev) => prev.filter((m) => m.id !== memoryId));
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
    }
  };

  const handleMemorySaved = (values, result) => {
    setMemories((prev) => prev.map((m) => (m.id === editingMemory.id ? applySavedEdit(m, values, result) : m)));
    setError("");
    setMessage("");
    if (isAwaitingReview(result)) {
      setMessage(t("timeCapsule.messages.savedAwaitingReview"));
      notify(t("timeCapsule.messages.savedAwaitingReview"), "success"); // dòng báo ở đầu trang, danh sách ở xa phía dưới
    }
    setEditingMemory(null);
  };

  return {
    memories, loading, loadError, loadMemories, nextBeforeId, loadingMore, loadMoreMemories,
    readers, message, setMessage, error, setError, editingMemory, setEditingMemory,
    handleDeleteMemory, handleMemorySaved,
  };
}
