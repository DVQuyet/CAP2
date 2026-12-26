import { useTranslation } from "react-i18next";
import "./CalendarApproval.css";

// Nhãn phạm vi của một lịch. Sự kiện chung do thành viên gửi hiện "Chờ duyệt" / "Bị từ chối" (kèm lý do) cho người tạo.
export default function CalendarScopeBadge({ event }) {
  const { t } = useTranslation();
  const status = event.approval_status;
  if (status === "pending" || status === "rejected") {
    return (
      <>
        <span className={`vn-scope-badge is-${status}`}>{t(`vnCalendar.approval.${status}`)}</span>
        <small>{t(`vnCalendar.approval.${status}Hint`)}</small>
        {status === "rejected" && event.rejection_reason ? <small>{t("vnCalendar.approval.reason", { reason: event.rejection_reason })}</small> : null}
      </>
    );
  }
  const scope = event.visibility === "global" ? "Global" : "Personal";
  return <span className={`vn-scope-badge is-${scope.toLowerCase()}`}>{t(`vnCalendar.messages.scope${scope}`)}</span>;
}
