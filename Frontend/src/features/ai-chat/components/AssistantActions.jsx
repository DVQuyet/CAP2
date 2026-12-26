import { useState } from "react";
import { useTranslation } from "react-i18next";
import { apiRequest } from "../../../services/api";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";

// Nút hành động trợ lý đề xuất (ví dụ "Thêm vào lịch"). Chỉ lưu khi người dùng bấm.
export function AssistantAction({ action }) {
  const { t } = useTranslation();
  const [state, setState] = useState("idle");
  const [error, setError] = useState("");
  if (action?.type !== "create_calendar_event" || !action.payload) return null;

  const run = async () => {
    setState("saving");
    setError("");
    try {
      await apiRequest("/api/calendar/events", {
        method: "POST",
        body: JSON.stringify(action.payload),
      });
      setState("done");
    } catch (actionError) {
      setState("idle");
      setError(friendlyErrorMessage(actionError, t));
    }
  };

  return (
    <div className="ai-message-action">
      <button type="button" className="ui-btn ui-btn--primary ui-btn--sm" onClick={run} disabled={state !== "idle"} aria-busy={state === "saving"}>
        <span className="material-symbols-outlined" aria-hidden="true">{state === "done" ? "event_available" : "calendar_add_on"}</span>
        {state === "done" ? t("aiChat.calendarDone") : state === "saving" ? t("aiChat.calendarSaving") : action.label || t("aiChat.calendarAdd")}
      </button>
      {error ? <small role="alert">{error}</small> : null}
    </div>
  );
}

// Thẻ xác nhận sửa/xóa lịch do trợ lý dựng: không bao giờ tự áp dụng. "Xác nhận" gọi API lịch có sẵn
// (PUT/DELETE /api/calendar/events/:id) bằng token của chính người dùng; backend vẫn kiểm tra chỉ chủ lịch mới được sửa/xóa.
export function EventChangeCard({ confirm, cancel }) {
  const { t } = useTranslation();
  const [state, setState] = useState("idle");
  const [error, setError] = useState("");
  const isDelete = confirm.type === "delete_calendar_event";
  const eventId = confirm.payload?.id;
  if (!eventId) return null;

  const run = async () => {
    setState("saving");
    setError("");
    try {
      await apiRequest(`/api/calendar/events/${encodeURIComponent(eventId)}`, isDelete
        ? { method: "DELETE" }
        : { method: "PUT", body: JSON.stringify(confirm.payload.changes || {}) });
      setState("done");
    } catch (actionError) {
      setState("idle");
      setError(friendlyErrorMessage(actionError, t));
    }
  };

  const finished = state === "done" || state === "cancelled";
  let doneText = "";
  if (state === "done") doneText = isDelete ? t("aiChat.eventDeleted") : t("aiChat.eventUpdated");
  if (state === "cancelled") doneText = t("aiChat.eventCancelled");

  return (
    <div className="ai-message-action ai-event-confirm">
      {finished ? (
        <small role="status" className="ai-event-confirm-note">{doneText}</small>
      ) : (
        <div className="ai-event-confirm-buttons">
          <button type="button" className={`ui-btn ui-btn--sm ${isDelete ? "ui-btn--danger" : "ui-btn--primary"}`} onClick={run} disabled={state === "saving"} aria-busy={state === "saving"}>
            <span className="material-symbols-outlined" aria-hidden="true">{isDelete ? "delete" : "check"}</span>
            {state === "saving" ? t("aiChat.eventWorking") : isDelete ? t("aiChat.eventConfirmDelete") : t("aiChat.eventConfirm")}
          </button>
          {cancel ? (
            <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" onClick={() => setState("cancelled")} disabled={state === "saving"}>
              {t("aiChat.eventCancel")}
            </button>
          ) : null}
        </div>
      )}
      {error ? <small role="alert">{error}</small> : null}
    </div>
  );
}
