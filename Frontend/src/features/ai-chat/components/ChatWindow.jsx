import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import useSlowLoading from "../../../shared/hooks/useSlowLoading";
import { getChoiceLabel, getMessageText } from "../model/chatMessage.js";
import { getLatestAssistantAnnouncement } from "../model/chatUx.js";
import { buildContextualSuggestions, buildWelcomeSuggestions } from "../model/followUps.js";
import useChatAutoScroll from "../hooks/useChatAutoScroll";
import useChatConversation from "../hooks/useChatConversation";
import useOnlineStatus from "../hooks/useOnlineStatus";
import useOpenOnTree from "../hooks/useOpenOnTree";
import usePendingQuestion from "../hooks/usePendingQuestion";
import useVisualViewport from "../hooks/useVisualViewport";
import ChatComposer from "./ChatComposer";
import ChatStatusBanners from "./ChatStatusBanners";
import MessageBubble from "./MessageBubble";
import SuggestionChips from "./SuggestionChips";
import TypingIndicator from "./TypingIndicator";

const MAX_RENDERED_MESSAGES = 120;
const COLD_START_DELAY_MS = 5000;

// Màn cảm ứng: tự đặt con trỏ vào ô nhập sẽ bật bàn phím ảo che mất câu trả lời, nên chỉ làm trên máy có chuột.
const hasFinePointer = () => window.matchMedia?.("(pointer: fine)").matches ?? true;

function ChatHeader({ hasMessages, confirmClear, onToggleClear, onClose }) {
  const { t } = useTranslation();
  return (
    <header className="ai-chat-header">
      <span className="ai-chat-avatar" aria-hidden="true"><span className="material-symbols-outlined">account_tree</span></span>
      <div className="ai-chat-heading"><strong>{t("aiChat.title")}</strong><small>{t("aiChat.subtitle")}</small></div>
      <button type="button" className="ui-btn ui-btn--ghost ui-btn--icon" onClick={onToggleClear} aria-label={t("aiChat.clearHistory")} title={t("aiChat.clearHistory")} disabled={!hasMessages} aria-expanded={confirmClear}>
        <span className="material-symbols-outlined" aria-hidden="true">delete_sweep</span>
      </button>
      <button type="button" className="ui-btn ui-btn--ghost ui-btn--icon" onClick={onClose} aria-label={t("aiChat.close")} title={t("aiChat.close")}>
        <span className="material-symbols-outlined" aria-hidden="true">close</span>
      </button>
    </header>
  );
}

function ChatWelcome({ examples, onPick }) {
  const { t } = useTranslation();
  return (
    <div className="ai-welcome">
      <span className="ai-welcome-icon" aria-hidden="true"><span className="material-symbols-outlined">forum</span></span>
      <h3>{t("aiChat.welcomeTitle")}</h3>
      <p>{t("aiChat.welcomeBody")}</p>
      <div className="ai-welcome-examples">
        {examples.map(({ id, text, ask }) => (
          <button key={id} type="button" className="ui-chip ui-chip--block" onClick={() => onPick(ask || text)}>
            <span className="material-symbols-outlined ui-chip__icon" aria-hidden="true">chat_bubble</span>
            <span className="ui-chip__label">{text}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function ChatMessagesPane({ listRef, onScroll, bannersProps, showWelcome, welcomeExamples, messages, currentMemberId, loading, coldStart, showScrollLatest, unreadCount, onScrollLatest, onPick, onCandidatePick, onRetry, onViewOnTree }) {
  const { t } = useTranslation();
  const liveAnnouncement = useMemo(() => getLatestAssistantAnnouncement(messages), [messages]);
  const scrollLabel = unreadCount > 0 ? t("aiChat.scrollToLatestUnread", { count: unreadCount }) : t("aiChat.scrollToLatest");
  return (
    <div className="ai-chat-body">
      <ChatStatusBanners {...bannersProps} />
      <div className="ai-chat-messages" ref={listRef} onScroll={onScroll} role="log" aria-live="polite" aria-relevant="additions">
        {showWelcome ? <ChatWelcome examples={welcomeExamples} onPick={onPick} /> : null}
        {messages.map((message, index) => (
          <MessageBubble
            key={message.id} message={message} currentMemberId={currentMemberId} loading={loading} isLatest={index === messages.length - 1}
            answeredText={messages[index + 1]?.role === "user" ? getMessageText(messages[index + 1]) : ""}
            onCandidatePick={onCandidatePick} onRetry={onRetry} onViewOnTree={onViewOnTree}
          />
        ))}
        {loading ? <TypingIndicator /> : null}
        {loading && coldStart ? (
          <div className="ai-notice" role="status"><span className="material-symbols-outlined" aria-hidden="true">hourglass_top</span><span>{t("aiChat.coldStartNotice")}</span></div>
        ) : null}
      </div>
      {showScrollLatest ? (
        <button type="button" className="ai-scroll-latest" onClick={onScrollLatest} aria-label={scrollLabel}>
          <span className="material-symbols-outlined" aria-hidden="true">arrow_downward</span>
          <span aria-hidden="true">{t("aiChat.scrollToLatest")}</span>
          {unreadCount > 0 ? <span className="ai-scroll-latest-badge" aria-hidden="true">{unreadCount}</span> : null}
        </button>
      ) : null}
      <span className="ui-visually-hidden" aria-live="polite" aria-atomic="true">{liveAnnouncement}</span>
    </div>
  );
}

export default function ChatWindow({ context, contextLoading, contextError, onRetryContext, people = [], peopleLoading, onBindPerson, onClose, pendingQuestion = null, onPendingConsumed }) {
  const { t } = useTranslation();
  const windowRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const beforeSendRef = useRef(null);
  const [input, setInput] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const isOnline = useOnlineStatus();
  const ready = Boolean(context?.clanId);
  const needsPersonSelection = Boolean(context?.clanId && !context?.currentMemberId);
  const handleViewOnTree = useOpenOnTree(onClose);
  useVisualViewport(windowRef);

  const onBeforeSend = useCallback(() => beforeSendRef.current?.(), []);
  const chat = useChatConversation({ context, ready, isOnline, t, onBeforeSend });
  const coldStart = useSlowLoading(chat.loading, COLD_START_DELAY_MS);
  const renderedMessages = useMemo(() => chat.messages.slice(Math.max(chat.messages.length - MAX_RENDERED_MESSAGES, 0)), [chat.messages]);
  const { showScrollLatest, unreadCount, handleScroll, scrollToLatest, markUserInteracted } = useChatAutoScroll(listRef, renderedMessages, chat.loading);
  useEffect(() => { beforeSendRef.current = markUserInteracted; }, [markUserInteracted]);
  useEffect(() => {
    if (ready && !needsPersonSelection && hasFinePointer()) inputRef.current?.focus();
    else windowRef.current?.focus();
  }, [ready, needsPersonSelection]);

  const canChat = ready && !needsPersonSelection && !contextLoading;
  usePendingQuestion({ pending: pendingQuestion, canSend: canChat && !chat.loading, blocked: !contextLoading && !canChat, send: chat.sendMessage, setInput, onConsumed: onPendingConsumed });

  const suggestions = useMemo(() => buildContextualSuggestions({ apiSuggestions: chat.apiSuggestions, messages: chat.messages, ready, needsPersonSelection, t }), [chat.apiSuggestions, chat.messages, ready, needsPersonSelection, t]);
  const lastFailed = useMemo(() => [...chat.messages].reverse().find((item) => item.retryText) || null, [chat.messages]);
  const welcomeExamples = useMemo(() => buildWelcomeSuggestions({ apiSuggestions: chat.apiSuggestions, t }), [chat.apiSuggestions, t]);
  const handleSend = (text = input, extra = {}, retryId = null) => {
    const trimmed = String(text || "").trim();
    if (!trimmed || chat.loading) return; // đang chờ trả lời: giữ nguyên chữ trong ô nhập
    const typed = text === input;
    if (typed) setInput("");
    if (typed || hasFinePointer()) inputRef.current?.focus();
    else windowRef.current?.focus({ preventScroll: true }); // nút vừa bấm sắp biến mất, giữ focus trong khung
    chat.sendMessage(trimmed, extra, retryId);
  };
  const handleCandidatePick = (candidate) => {
    handleSend(t("aiChat.pickLabel", { label: getChoiceLabel(candidate, t) }), { clarificationChoice: candidate.id });
  };
  const handleTranscript = (transcript, errorMessage) => {
    if (errorMessage) chat.addAssistantNotice(errorMessage);
    else if (transcript) { setInput(transcript); handleSend(transcript); }
  };
  const handleKeyDown = (event) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    if (confirmClear) setConfirmClear(false);
    else onClose?.();
  };

  return (
    <section ref={windowRef} tabIndex={-1} className="ai-chat-window" data-tree-cover role="dialog" aria-label={t("aiChat.windowLabel")} onKeyDown={handleKeyDown}>
      <ChatHeader hasMessages={chat.messages.length > 0} confirmClear={confirmClear} onToggleClear={() => { chat.setClearError(""); setConfirmClear((value) => !value); }} onClose={onClose} />
      <ChatMessagesPane
        listRef={listRef} onScroll={handleScroll} showWelcome={ready && !contextLoading && !needsPersonSelection && chat.messages.length === 0 && !chat.loading}
        welcomeExamples={welcomeExamples} messages={renderedMessages} currentMemberId={context?.currentMemberId} loading={chat.loading} coldStart={coldStart} showScrollLatest={showScrollLatest} unreadCount={unreadCount}
        onScrollLatest={() => scrollToLatest(false)} onPick={(question) => handleSend(question)} onCandidatePick={handleCandidatePick}
        onRetry={(text, extra, id) => handleSend(text, extra || {}, id)} onViewOnTree={handleViewOnTree}
        bannersProps={{
          isOnline, hasFailedRetry: Boolean(lastFailed), onRetryLast: lastFailed ? () => handleSend(lastFailed.retryText, lastFailed.retryExtra || {}, lastFailed.id) : null,
          confirmClear, clearing: chat.clearing, clearError: chat.clearError, onConfirmClear: async () => { if (await chat.clearHistory()) setConfirmClear(false); },
          onCancelClear: () => setConfirmClear(false), contextLoading, contextError, onRetryContext, needsPersonSelection, ready, people, peopleLoading, onBindPerson,
        }}
      />
      <SuggestionChips suggestions={suggestions} onPick={(question) => handleSend(question)} disabled={!ready || chat.loading} />
      <ChatComposer inputRef={inputRef} value={input} onChange={setInput} onSend={() => handleSend()} onTranscript={handleTranscript} ready={ready} loading={chat.loading} isOnline={isOnline} />
    </section>
  );
}
