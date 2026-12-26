import { useTranslation } from "react-i18next";
import useCalendarExport from "../hooks/useCalendarExport.js";
import "./CalendarExportButton.css";

export default function CalendarExportButton({ year }) {
  const { t } = useTranslation();
  const { exporting, exportCalendar } = useCalendarExport(year);

  return (
    <button type="button" className="vn-export-ics" onClick={exportCalendar} disabled={exporting} aria-busy={exporting} title={t("vnCalendar.export.hint")}>
      <span className="material-symbols-outlined" aria-hidden="true">{exporting ? "hourglass_top" : "download"}</span>
      {exporting ? t("vnCalendar.export.loading") : t("vnCalendar.export.button")}
    </button>
  );
}
