import { useCallback, useEffect, useState } from "react";
import { askChatbot, clearChatbotHistory, getChatbotHistory, getChatbotSuggestions } from "../../../api/chatbotService";
import { isNetworkError, normalizeSuggestions, prepareMessagesForRetry } from "../model/chatUx.js";

function makeLocalMessage(role, content, extra = {}) {
  return {
    id: `${role}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    role,
    content,
    created_at: new Date().toISOString(),
    ...extra,
  };
}

function mapHistoryItem(item) {
  return {
    id: item.id,
    role: item.role === "assistant" ? "assistant" : "user",
    content: item.message,
    metadata: item.metadata,
    feedbackRating: item.feedbackRating ?? null,
    created_at: item.created_at,
  };
}

function buildErrorMessage(error, messageText, extra, isOnline, t) {
  const data = error?.data || {};
  const offline = isNetworkError(error, isOnline);
  const content = data.answer || (offline ? t("aiChat.offlineErrorMessage") : error?.message || t("aiChat.errorFallback"));
  return makeLocalMessage("assistant", content, {
    metadata: data,
    candidates: data.candidates || [],
    isError: !data.answer,
    errorKind: offline ? "offline" : "server",
    retryText: data.answer ? null : messageText,
    retryExtra: data.answer ? null : extra,
  });
}

// Quản lý lịch sử, gợi ý, gửi câu hỏi, báo lỗi mất mạng và thử lại cho cửa sổ chat.
export default function useChatConversation({ context, ready, isOnline, t, onBeforeSend }) {
  const [messages, setMessages] = useState([]);
  const [apiSuggestions, setApiSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState("");

  useEffect(() => {
    if (!ready) return undefined;
    let cancelled = false;
    const params = { clanId: context.clanId, currentMemberId: context.currentMemberId };
    getChatbotSuggestions(params)
      .then((data) => { if (!cancelled) setApiSuggestions(normalizeSuggestions(data.suggestions, "init")); })
      .catch(() => {});
    getChatbotHistory({ ...params, limit: 40 })
      .then((data) => { if (!cancelled && Array.isArray(data.messages)) setMessages(data.messages.map(mapHistoryItem)); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [ready, context?.clanId, context?.currentMemberId]);

  const sendMessage = useCallback(async (rawText, extra = {}, retryMessageId = null) => {
    const messageText = String(rawText || "").trim();
    if (!messageText || loading || !ready) return false;
    onBeforeSend?.();
    if (!isOnline) {
      setMessages((prev) => {
        const prepared = prepareMessagesForRetry(prev, retryMessageId, messageText);
        const next = prepared.appendUserMessage ? [...prepared.messages, makeLocalMessage("user", messageText)] : prepared.messages;
        return [...next, buildErrorMessage(null, messageText, extra, false, t)];
      });
      return true;
    }
    setLoading(true);
    setMessages((prev) => {
      const prepared = prepareMessagesForRetry(prev, retryMessageId, messageText);
      return prepared.appendUserMessage ? [...prepared.messages, makeLocalMessage("user", messageText)] : prepared.messages;
    });
    try {
      const data = await askChatbot({ message: messageText, clanId: context.clanId, currentMemberId: context.currentMemberId, ...extra });
      const nextSuggestions = normalizeSuggestions(data.suggestions, `reply-${Date.now()}`);
      if (nextSuggestions.length) setApiSuggestions(nextSuggestions);
      setMessages((prev) => [...prev, makeLocalMessage("assistant", data.answer || t("aiChat.noAnswer"), { metadata: data, candidates: data.candidates || [] })]);
    } catch (error) {
      setMessages((prev) => [...prev, buildErrorMessage(error, messageText, extra, isOnline, t)]);
    } finally {
      setLoading(false);
    }
    return true;
  }, [context?.clanId, context?.currentMemberId, isOnline, loading, onBeforeSend, ready, t]);

  const clearHistory = useCallback(async () => {
    setClearError("");
    setClearing(true);
    try {
      await clearChatbotHistory({ clanId: context.clanId, currentMemberId: context.currentMemberId });
      setMessages([]);
      return true;
    } catch {
      setClearError(t("aiChat.clearHistoryError"));
      return false;
    } finally {
      setClearing(false);
    }
  }, [context?.clanId, context?.currentMemberId, t]);

  const addAssistantNotice = useCallback((text) => {
    setMessages((prev) => [...prev, makeLocalMessage("assistant", text, { isError: true, errorKind: "server" })]);
  }, []);

  return { messages, apiSuggestions, loading, clearing, clearError, setClearError, sendMessage, clearHistory, addAssistantNotice };
}
