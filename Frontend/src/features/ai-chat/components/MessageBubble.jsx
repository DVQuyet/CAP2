import RelationshipCard from "./RelationshipCard";
import ClarificationChips from "./ClarificationChips";
import { AssistantAction, EventChangeCard } from "./AssistantActions";
import MessageActions from "./MessageActions";
import { MessageErrorHead, MessageRetryAction } from "./MessageErrorRetry";
import { getClarificationOptions, getMessageText, getPersonChoices } from "../model/chatMessage.js";

// isLatest: tin cuối cùng của hội thoại; answeredText: câu người dùng gửi ngay sau tin này (để đánh dấu lựa chọn đã bấm).
export default function MessageBubble({ message, currentMemberId, isLatest = false, answeredText = "", onCandidatePick, onRetry, onViewOnTree, loading = false }) {
  const isUser = message.role === "user";
  const isError = !isUser && Boolean(message.isError || message.retryText);
  const options = isUser ? [] : getClarificationOptions(message);
  const choices = isUser || options.length ? [] : getPersonChoices(message);
  const actions = message.actions || message.metadata?.actions || [];
  const eventConfirm = actions.find((action) => action?.type === "update_calendar_event" || action?.type === "delete_calendar_event");
  const eventCancel = actions.find((action) => action?.type === "cancel_calendar_action");

  return (
    <div className={`ai-message-row ${isUser ? "from-user" : "from-assistant"}`}>
      <div className="ai-message-stack">
        <div className={`ai-message ${isUser ? "ai-msg-user" : "ai-msg-bot"}${isError ? " is-error" : ""}`}>
          {isError ? <MessageErrorHead errorKind={message.errorKind} /> : null}
          <p>{getMessageText(message)}</p>
          {!isUser ? (
            <RelationshipCard message={message} currentMemberId={currentMemberId} hidePeople={options.length > 0 || choices.length > 0} onOpenPerson={onViewOnTree ? (id) => onViewOnTree([id]) : undefined} />
          ) : null}
          <ClarificationChips options={options} active={isLatest && !loading} answeredText={answeredText} onPick={onCandidatePick} />
          <ClarificationChips options={choices} active={!loading} onPick={onCandidatePick} />
          {!isUser ? <MessageRetryAction message={message} onRetry={onRetry} disabled={loading} /> : null}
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
