import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { notify } from "../../../shared/utils/toast";
import { fetchCalendarRange } from "../api";
import { buildCalendarIcs, exportRange, icsFileName } from "../model/calendarIcs.js";

function downloadIcs(content, fileName) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Tải các sự kiện người dùng đang được xem, từ năm đang mở trên lịch, thành một file .ics.
export default function useCalendarExport(year) {
  const { t } = useTranslation();
  const [exporting, setExporting] = useState(false);
  const busyRef = useRef(false);

  const exportCalendar = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setExporting(true);
    try {
      const range = exportRange(year);
      const { events, clanName } = await fetchCalendarRange(range);
      if (!events.length) {
        notify(t("vnCalendar.export.empty", { from: year, to: range.lastYear }), "info");
        return;
      }
      const calendarName = clanName ? t("vnCalendar.export.calendarName", { clan: clanName }) : t("vnCalendar.export.calendarNameFallback");
      const labels = {
        calendarName,
        birthday: t("vnCalendar.export.birthday"),
        anniversary: (lunar) => t("vnCalendar.export.anniversary", lunar),
      };
      downloadIcs(buildCalendarIcs({ events, year, labels }), icsFileName(calendarName, year));
      notify(t("vnCalendar.export.success", { from: year, to: range.lastYear }), "success");
    } catch (error) {
      notify(friendlyErrorMessage(error, t), "error");
    } finally {
      busyRef.current = false;
      setExporting(false);
    }
  }, [t, year]);

  return { exporting, exportCalendar };
}
