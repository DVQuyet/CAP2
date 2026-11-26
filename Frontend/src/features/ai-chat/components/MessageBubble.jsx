import { useTranslation } from "react-i18next";
import RelationshipCard from "./RelationshipCard";
import ClarificationChips from "./ClarificationChips";
import { AssistantAction, EventChangeCard } from "./AssistantActions";
import MessageActions from "./MessageActions";
import { getMessageText } from "../model/chatMessage.js";

export default function MessageBubble({ message, onCandidatePick, onRetry, onViewOnTree }) {
  const { t } = useTranslation();
  const isUser = message.role === "user";
  const actions = message.actions || message.metadata?.actions || [];
  const eventConfirm = actions.find((action) => action?.type === "update_calendar_event" || action?.type === "delete_calendar_event");
  const eventCancel = actions.find((action) => action?.type === "cancel_calendar_action");

  return (
    <div className={`ai-message-row ${isUser ? "from-user" : "from-assistant"}`}>
      <div className="ai-message-stack">
        <div className={`ai-message ${isUser ? "ai-msg-user" : "ai-msg-bot"}`}>
          <p>{getMessageText(message)}</p>
          {!isUser ? <RelationshipCard message={message} /> : null}
          {!isUser ? <ClarificationChips message={message} onPick={onCandidatePick} /> : null}
          {!isUser && message.retryText ? (
            <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm ai-retry-btn" onClick={() => onRetry?.(message.retryText, message.retryExtra)}>
              <span className="material-symbols-outlined" aria-hidden="true">refresh</span>
              {t("aiChat.retry")}
            </button>
          ) : null}
          {!isUser && actions.length ? actions.map((action, index) => (
            <AssistantAction key={`${action.type}-${index}`} action={action} />
          )) : null}
          {!isUser && eventConfirm ? <EventChangeCard confirm={eventConfirm} cancel={eventCancel} /> : null}
        </div>
        {!isUser ? <MessageActions message={message} onViewOnTree={onViewOnTree} /> : null}
      </div>
    </div>
  );
}
