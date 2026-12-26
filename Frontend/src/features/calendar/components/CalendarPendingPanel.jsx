import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getSocket } from "../../../services/socket";
import useAsyncData from "../../../shared/hooks/useAsyncData.js";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { notify } from "../../../shared/utils/toast";
import { fetchPendingEvents, reviewPendingEvent } from "../api";
import "./CalendarApproval.css";

const EMPTY_LIST = [];
const displayDate = (iso) => String(iso || "").split("-").reverse().join("/");

function PendingItem({ event, busy, onReview }) {
  const { t } = useTranslation();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <li className="vn-pending-item">
      <div>
        <strong>{event.title}</strong>
        <span>{displayDate(event.date)}{event.time ? ` • ${event.time}` : ""}</span>
        <small>{t("vnCalendar.approval.sender", { name: event.creator_name })}</small>
        {event.note ? <p>{event.note}</p> : null}
      </div>
      {rejecting ? (
        <div className="vn-pending-reject">
          <input
            value={reason}
            maxLength={500}
            onChange={(change) => setReason(change.target.value)}
            placeholder={t("vnCalendar.approval.reasonPlaceholder")}
            aria-label={t("vnCalendar.approval.reasonPlaceholder")}
          />
          <button type="button" className="is-reject" disabled={busy} onClick={() => onReview(event, false, reason.trim())}>
            {t("vnCalendar.approval.confirmReject")}
          </button>
          <button type="button" disabled={busy} onClick={() => setRejecting(false)}>{t("vnCalendar.form.cancel")}</button>
        </div>
      ) : (
        <div className="vn-pending-actions">
          <button type="button" className="is-approve" disabled={busy} onClick={() => onReview(event, true)}>{t("vnCalendar.approval.approve")}</button>
          <button type="button" className="is-reject" disabled={busy} onClick={() => setRejecting(true)}>{t("vnCalendar.approval.reject")}</button>
        </div>
      )}
    </li>
  );
}

// Sự kiện chung do thành viên gửi, chờ quản lý/trưởng họ duyệt. Không có gì chờ thì không hiện.
export default function CalendarPendingPanel({ onReviewed }) {
  const { t } = useTranslation();
  const { data: events, reload } = useAsyncData(fetchPendingEvents, { initialData: EMPTY_LIST });
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;
    const onChange = (change) => {
      if (change?.type === "calendar_event") reload();
    };
    socket.on("pending_approval_changed", onChange);
    return () => socket.off("pending_approval_changed", onChange);
  }, [reload]);

  const review = async (event, approve, reason) => {
    setBusyId(event.id);
    try {
      await reviewPendingEvent(event.id, approve, reason);
      notify(t(approve ? "vnCalendar.approval.approvedDone" : "vnCalendar.approval.rejectedDone"), "success");
      onReviewed?.();
    } catch (error) {
      notify(friendlyErrorMessage(error, t), "error");
    } finally {
      setBusyId(null);
      reload();
    }
  };

  if (!events?.length) return null;
  return (
    <section className="vn-pending-panel" aria-label={t("vnCalendar.approval.pendingTitle", { total: events.length })}>
      <h3>{t("vnCalendar.approval.pendingTitle", { total: events.length })}</h3>
      <p>{t("vnCalendar.approval.pendingListHint")}</p>
      <ul>
        {events.map((event) => <PendingItem key={event.id} event={event} busy={busyId === event.id} onReview={review} />)}
      </ul>
    </section>
  );
}
