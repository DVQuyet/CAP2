// Hàm thuần hỗ trợ UX cho cửa sổ chat AI: cuộn tự động, lỗi mạng, thử lại và gợi ý theo ngữ cảnh.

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

function dedupeSuggestions(items, excludeText = "") {
  const seen = new Set(excludeText ? [excludeText.toLowerCase()] : []);
  const out = [];
  for (const item of items) {
    const key = String(item?.text || "").trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= 6) break;
  }
  return out;
}

function lastOfRole(messages, role) {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index]?.role === role) return messages[index];
  }
  return null;
}

// Gợi ý theo ngữ cảnh: ưu tiên gợi ý từ API; khi trống thì sinh gợi ý theo người vừa hỏi hoặc câu mẫu.
export function buildContextualSuggestions({ apiSuggestions = [], messages = [], ready = false, needsPersonSelection = false, t }) {
  if (!ready || needsPersonSelection) return [];
  const lastUser = lastOfRole(messages, "user");
  const lastUserText = String(lastUser?.content || "").trim();
  const fromApi = dedupeSuggestions(normalizeSuggestions(apiSuggestions, "api"), lastUserText);
  if (fromApi.length) return fromApi;

  // Khi đang ở màn chào trống (chưa có tin), màn chào đã có 3 câu mẫu lớn nên không lặp thêm dải chip dưới ô nhập.
  if (!messages.length || typeof t !== "function") return [];

  const lastBot = lastOfRole(messages, "assistant");
  const targetName = lastBot?.metadata?.targetPerson?.name;
  const fallback = targetName
    ? [
        { id: "ctx-birth", text: t("aiChat.suggestPersonBirth", { name: targetName }) },
        { id: "ctx-children", text: t("aiChat.suggestPersonChildren", { name: targetName }) },
        { id: "ctx-parents", text: t("aiChat.suggestPersonParents", { name: targetName }) },
      ]
    : [
        { id: "ctx-ex1", text: t("aiChat.example1") },
        { id: "ctx-ex2", text: t("aiChat.example2") },
        { id: "ctx-ex3", text: t("aiChat.example3") },
      ];
  return dedupeSuggestions(fallback, lastUserText);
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
