import { useState } from "react";
import { useTranslation } from "react-i18next";
import { sendChatbotFeedback } from "../../../api/chatbotService";
import { getFeedbackMessageId, getInitialFeedbackRating, getMessagePathIds, getMessagePersonIds, nextFeedbackState } from "../utils/feedbackState";

// Hàng nút dưới bong bóng trợ lý: 👍/👎 (kèm ô góp ý khi 👎) và "Xem trên cây".
export default function MessageActions({ message, onViewOnTree }) {
  const { t } = useTranslation();
  const feedbackId = getFeedbackMessageId(message);
  const personIds = getMessagePersonIds(message);
  const pathIds = getMessagePathIds(message);
  const [rating, setRating] = useState(() => getInitialFeedbackRating(message));
  const [error, setError] = useState("");
  const [askComment, setAskComment] = useState(false);
  const [comment, setComment] = useState("");
  const [thanks, setThanks] = useState(false);
  const [sending, setSending] = useState(false);

  if (!feedbackId && !personIds.length) return null;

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
        {feedbackId ? (
          <>
            <button type="button" aria-pressed={rating === 1} aria-label={t("aiChat.feedbackHelpful")} title={t("aiChat.feedbackHelpful")} onClick={() => handleRate(1)} disabled={sending}>
              <span className="material-symbols-outlined" aria-hidden="true">thumb_up</span>
            </button>
            <button type="button" aria-pressed={rating === -1} aria-label={t("aiChat.feedbackNotHelpful")} title={t("aiChat.feedbackNotHelpful")} onClick={() => handleRate(-1)} disabled={sending}>
              <span className="material-symbols-outlined" aria-hidden="true">thumb_down</span>
            </button>
          </>
        ) : null}
        {personIds.length ? (
          <button type="button" title={pathIds.length ? t("aiChat.viewPathOnTreeTitle") : t("aiChat.viewOnTreeTitle")} onClick={() => onViewOnTree?.(personIds, pathIds)}>
            <span className="material-symbols-outlined" aria-hidden="true">account_tree</span>
            {pathIds.length ? t("aiChat.viewPathOnTree") : t("aiChat.viewOnTree")}
          </button>
        ) : null}
      </div>
      {askComment ? (
        <form className="ai-feedback-comment" onSubmit={sendComment}>
          <input
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            placeholder={t("aiChat.feedbackCommentPlaceholder")}
            aria-label={t("aiChat.feedbackCommentLabel")}
            maxLength={500}
            autoComplete="off"
          />
          <button type="submit" disabled={!comment.trim()}>{t("aiChat.feedbackSend")}</button>
          <button type="button" onClick={() => setAskComment(false)}>{t("aiChat.feedbackSkip")}</button>
        </form>
      ) : null}
      {thanks ? <small className="ai-feedback-note" role="status">{t("aiChat.feedbackThanks")}</small> : null}
      {error ? <small className="ai-feedback-note is-error" role="alert">{error}</small> : null}
    </>
  );
}
