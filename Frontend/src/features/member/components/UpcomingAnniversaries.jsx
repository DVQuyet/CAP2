import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import useAsyncData from "../../../shared/hooks/useAsyncData.js";
import { formatDateVN, todayIsoDate } from "../../../shared/utils/dateFormat";
import { fetchCalendarEvents } from "../api.js";
import { pickUpcoming, upcomingRange } from "../model/upcomingAnniversaries.js";
import "./UpcomingAnniversaries.css";

const EMPTY = [];

// Giỗ và sinh nhật trong 30 ngày tới. Không có gì, đang tải hoặc tải lỗi thì không chiếm chỗ trên trang.
export default function UpcomingAnniversaries({ calendarPath = "/user/calendar" }) {
  const { t } = useTranslation();
  const today = todayIsoDate();
  const loader = useCallback(() => fetchCalendarEvents(upcomingRange(today)), [today]);
  const { data } = useAsyncData(loader);
  const items = useMemo(() => pickUpcoming(data || EMPTY, today), [data, today]);
  if (!items.length) return null;

  const when = (daysLeft) => {
    if (daysLeft === 0) return t("member.dashboard.upcoming.today");
    if (daysLeft === 1) return t("member.dashboard.upcoming.tomorrow");
    return t("member.dashboard.upcoming.inDays", { count: daysLeft });
  };

  return (
    <section className="member-panel member-upcoming" aria-labelledby="member-upcoming-title">
      <div className="member-panel-header">
        <div>
          <h2 id="member-upcoming-title">{t("member.dashboard.upcoming.title")}</h2>
          <p>{t("member.dashboard.upcoming.subtitle")}</p>
        </div>
        <Link to={calendarPath} className="member-btn member-btn-ghost member-upcoming-link">
          <span className="material-symbols-outlined" aria-hidden="true">calendar_month</span>
          {t("member.dashboard.upcoming.viewCalendar")}
        </Link>
      </div>
      <ul className="member-upcoming-list">
        {items.map((item) => (
          <li key={item.id} className={`member-upcoming-item${item.daysLeft === 0 ? " is-today" : ""}`}>
            <span className="material-symbols-outlined" aria-hidden="true">
              {item.type === "birthday" ? "celebration" : "event_note"}
            </span>
            <div className="member-upcoming-text">
              <strong>{item.title}</strong>
              <p>
                {formatDateVN(item.date)}
                {item.lunar ? ` · ${t("member.dashboard.upcoming.lunar", { date: item.lunar })}` : ""}
              </p>
            </div>
            <span className="member-upcoming-when">{when(item.daysLeft)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
