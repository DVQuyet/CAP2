import { useState } from "react";
import { useTranslation } from "react-i18next";
import { sendChatbotFeedback } from "../../../api/chatbotService";
import { getFeedbackMessageId, getInitialFeedbackRating, getMessagePathIds, getMessagePersonIds, nextFeedbackState } from "../utils/feedbackState";
import { getMessageText } from "../model/chatMessage.js";
import useCopyText from "../hooks/useCopyText";

const GHOST = "ui-btn ui-btn--ghost ui-btn--sm";

// Nút "Sao chép" câu trả lời; báo "Đã chép" 2 giây, lỗi thì nhắc chép tay.
function CopyButton({ text }) {
  const { t } = useTranslation();
  const { status, copy } = useCopyText();
  return (
    <>
      <button type="button" className={GHOST} title={t("aiChat.copyTitle")} onClick={() => copy(text)}>
        <span className="material-symbols-outlined" aria-hidden="true">{status === "copied" ? "check" : "content_copy"}</span>
        <span aria-live="polite">{status === "copied" ? t("aiChat.copied") : t("aiChat.copy")}</span>
      </button>
      {status === "failed" ? <small className="ai-feedback-note is-error" role="alert">{t("aiChat.copyFailed")}</small> : null}
    </>
  );
}

// Hàng nút dưới bong bóng trợ lý: 👍/👎 (kèm ô góp ý khi 👎), "Xem trên cây" và "Sao chép".
export default function MessageActions({ message, onViewOnTree }) {
  const { t } = useTranslation();
  const feedbackId = getFeedbackMessageId(message);
  const personIds = getMessagePersonIds(message);
  const pathIds = getMessagePathIds(message);
  const copyText = message.retryText ? "" : getMessageText(message);
  const [rating, setRating] = useState(() => getInitialFeedbackRating(message));
  const [error, setError] = useState("");
  const [askComment, setAskComment] = useState(false);
  const [comment, setComment] = useState("");
  const [thanks, setThanks] = useState(false);
  const [sending, setSending] = useState(false);

  if (!feedbackId && !personIds.length && !copyText) return null;

  const submit = async (nextRating, text) => {
    const previous = rating;
    setRating(nextRating);
    setError("");
    setSending(true);
    try {
      await sendChatbotFeedback(feedbackId, nextRating, text);
      if (text) setThanks(true);
    } catch {
      setRating(previous);
      setAskComment(false);
      setError(t("aiChat.feedbackError"));
    } finally {
      setSending(false);
    }
  };

  const handleRate = (clicked) => {
    const next = nextFeedbackState(rating, clicked);
    if (!next.send || sending) return;
    setThanks(false);
    setAskComment(clicked === -1);
    submit(next.rating);
  };

  const sendComment = (event) => {
    event.preventDefault();
    const text = comment.trim();
    setAskComment(false);
    if (text) submit(-1, text);
  };

  return (
    <>
      <div className="ai-msg-actions">
        {personIds.length ? (
          <button type="button" className={GHOST} title={pathIds.length ? t("aiChat.viewPathOnTreeTitle") : t("aiChat.viewOnTreeTitle")} aria-label={pathIds.length ? t("aiChat.viewPathOnTree") : t("aiChat.viewOnTree")} onClick={() => onViewOnTree?.(personIds, pathIds)}>
            <span className="material-symbols-outlined" aria-hidden="true">account_tree</span>
            <span className="ai-msg-actions__label">{pathIds.length ? t("aiChat.viewPathOnTree") : t("aiChat.viewOnTree")}</span>
          </button>
        ) : null}
        {copyText ? <CopyButton text={copyText} /> : null}
        {feedbackId ? [1, -1].map((value) => (
          <button key={value} type="button" className={`${GHOST} ui-btn--icon`} aria-pressed={rating === value} aria-label={t(value === 1 ? "aiChat.feedbackHelpful" : "aiChat.feedbackNotHelpful")} title={t(value === 1 ? "aiChat.feedbackHelpful" : "aiChat.feedbackNotHelpful")} onClick={() => handleRate(value)} disabled={sending}>
            <span className="material-symbols-outlined" aria-hidden="true">{value === 1 ? "thumb_up" : "thumb_down"}</span>
          </button>
        )) : null}
      </div>
      {askComment ? (
        <form className="ai-feedback-comment" onSubmit={sendComment}>
          <input className="ui-input" value={comment} onChange={(event) => setComment(event.target.value)} placeholder={t("aiChat.feedbackCommentPlaceholder")} aria-label={t("aiChat.feedbackCommentLabel")} maxLength={500} autoComplete="off" />
          <button type="submit" className="ui-btn ui-btn--secondary ui-btn--sm" disabled={!comment.trim()}>{t("aiChat.feedbackSend")}</button>
          <button type="button" className={GHOST} onClick={() => setAskComment(false)}>{t("aiChat.feedbackSkip")}</button>
        </form>
      ) : null}
      {thanks ? <small className="ai-feedback-note" role="status">{t("aiChat.feedbackThanks")}</small> : null}
      {error ? <small className="ai-feedback-note is-error" role="alert">{error}</small> : null}
    </>
  );
}
