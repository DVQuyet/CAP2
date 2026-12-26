import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { countUnreadAssistantMessages, isNearBottom } from "../model/chatUx.js";

function prefersReducedMotion() {
  return typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

const ANSWER_TOP_GAP = 12;

// Đích cuộn khi có tin mới: cuối danh sách; câu trả lời cao hơn khung thì dừng ở đầu câu để đọc từ đầu.
function targetScrollTop(node, isAnswer) {
  const row = isAnswer ? node.querySelector(".ai-message-row:last-of-type") : null;
  if (!row || row.offsetHeight <= node.clientHeight) return node.scrollHeight;
  return node.scrollTop + row.getBoundingClientRect().top - node.getBoundingClientRect().top - ANSWER_TOP_GAP;
}

// Cuộn tự động hợp lý: không gọi setState trong effect; chỉ tự kéo xuống khi đang ở cuối hoặc vừa gửi tin.
export default function useChatAutoScroll(listRef, messages, loading) {
  const nearBottomRef = useRef(true);
  const initializedRef = useRef(false);
  const lastTopRef = useRef(0);
  const [scrollState, setScrollState] = useState({ scrolledUp: false, readUpToCount: 0 });

  const scrollToLatest = useCallback((instant = false) => {
    const node = listRef.current;
    if (!node) return;
    const behavior = instant || prefersReducedMotion() ? "auto" : "smooth";
    if (typeof node.scrollTo === "function") node.scrollTo({ top: node.scrollHeight, behavior });
    else node.scrollTop = node.scrollHeight;
    nearBottomRef.current = true;
    setScrollState({ scrolledUp: false, readUpToCount: messages.length });
  }, [listRef, messages.length]);

  const markUserInteracted = useCallback(() => {
    nearBottomRef.current = true;
    setScrollState({ scrolledUp: false, readUpToCount: messages.length + 1 });
  }, [messages.length]);

  const handleScroll = useCallback(() => {
    const node = listRef.current;
    if (!node) return;
    const near = isNearBottom(node);
    // Cuộn mượt tự động chỉ đi xuống; chỉ coi là "đang đọc tin cũ" khi người dùng cuộn lên.
    const movedUp = node.scrollTop < lastTopRef.current;
    lastTopRef.current = node.scrollTop;
    if (!near && !movedUp) return;
    nearBottomRef.current = near;
    setScrollState((prev) => {
      if (near) return prev.scrolledUp ? { scrolledUp: false, readUpToCount: messages.length } : prev;
      return prev.scrolledUp ? prev : { scrolledUp: true, readUpToCount: messages.length };
    });
  }, [listRef, messages.length]);

  const lastMessage = messages[messages.length - 1] || null;
  const lastRole = lastMessage?.role ?? null;

  useEffect(() => {
    const node = listRef.current;
    if (!node) return;
    if (!initializedRef.current) {
      if (!messages.length && !loading) return;
      initializedRef.current = true;
      node.scrollTop = node.scrollHeight;
      nearBottomRef.current = true;
      return;
    }
    if (lastRole === "user" || nearBottomRef.current) {
      node.scrollTop = targetScrollTop(node, lastRole === "assistant" && !loading);
      nearBottomRef.current = true;
    }
  }, [listRef, messages.length, loading, lastRole]);

  const unreadCount = useMemo(
    () => (scrollState.scrolledUp ? countUnreadAssistantMessages(messages, scrollState.readUpToCount) : 0),
    [messages, scrollState.readUpToCount, scrollState.scrolledUp],
  );

  return { showScrollLatest: scrollState.scrolledUp, unreadCount, handleScroll, scrollToLatest, markUserInteracted };
}
