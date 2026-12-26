// Hàm thuần hỗ trợ UX cho cửa sổ chat AI: cuộn tự động, lỗi mạng và thử lại. Chọn câu gợi ý nằm ở followUps.js.

export const SCROLL_BOTTOM_THRESHOLD = 72;

export function isNearBottom({ scrollTop = 0, scrollHeight = 0, clientHeight = 0 } = {}, threshold = SCROLL_BOTTOM_THRESHOLD) {
  return scrollHeight - scrollTop - clientHeight <= threshold;
}

export function isNetworkError(error, online = true) {
  if (!online) return true;
  if (!error) return false;
  if (error.status === 0 || error.name === "TypeError") return true;
  const msg = String(error.message || "").toLowerCase();
  return msg.includes("failed to fetch") || msg.includes("networkerror") || msg.includes("network request failed") || msg.includes("load failed");
}

export function normalizeSuggestions(list, prefix = "sug") {
  return (Array.isArray(list) ? list : [])
    .map((item, index) => {
      const isText = typeof item === "string";
      return {
        id: (!isText && item?.id) || `${prefix}-${index}`,
        text: String(isText ? item : item?.text || "").trim(),
        hint: isText ? undefined : item?.hint,
        intent_hint: isText ? undefined : item?.intent_hint,
      };
    })
    .filter((item) => item.text);
}

// Khi bấm "Thử lại": bỏ bong bóng lỗi cũ và tránh nhân đôi câu hỏi người dùng ngay trước đó.
export function prepareMessagesForRetry(messages = [], failedMessageId, messageText) {
  const trimmed = String(messageText || "").trim();
  const next = failedMessageId ? messages.filter((item) => item.id !== failedMessageId) : [...messages];
  const last = next[next.length - 1];
  const duplicateUser = last && last.role === "user" && String(last.content || "").trim() === trimmed;
  return { messages: next, appendUserMessage: !duplicateUser };
}

// Lịch sử tải xong sau khi đã gửi câu mới: giữ các tin gửi từ lúc bắt đầu tải (since, ISO), trừ tin máy chủ đã trả kèm.
export function mergeLoadedHistory(history, current = [], since = "") {
  const recent = current.filter((item) => typeof item.id === "string" && item.created_at >= since);
  const saved = history.slice(-recent.length);
  return [...history, ...recent.filter((item) => !saved.some((old) => old.role === item.role && old.content === item.content))];
}

export function getLatestAssistantAnnouncement(messages = []) {
  const last = messages[messages.length - 1];
  if (!last || last.role !== "assistant") return "";
  return String(last.content || last.message || "").trim();
}

export function countUnreadAssistantMessages(messages = [], readUpToCount = 0) {
  const start = Math.max(0, Number(readUpToCount) || 0);
  let count = 0;
  for (let index = start; index < messages.length; index += 1) {
    if (messages[index]?.role === "assistant") count += 1;
  }
  return count;
}
