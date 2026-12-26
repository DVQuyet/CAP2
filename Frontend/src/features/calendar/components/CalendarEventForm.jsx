import { useTranslation } from "react-i18next";
import CalendarPersonFields from "./CalendarPersonFields";
import { eventTypeOptions } from "../model/eventForm.js";
import "./CalendarEventForm.css";

const REMINDER_DAYS = ["0", "1", "2", "3", "7", "14", "30"];

function VisibilityField({ form, onChange, canCreateGlobal }) {
  const { t } = useTranslation();
  return (
    <label className="vn-reminder-field">
      {t("vnCalendar.form.visibility")}
      <select value={form.visibility} disabled={!canCreateGlobal} onChange={(event) => onChange("visibility", event.target.value)}>
        <option value="personal">{t("vnCalendar.form.visibilityPersonal")}</option>
        <option value="global">{t("vnCalendar.form.visibilityGlobal")}</option>
      </select>
      <small>{canCreateGlobal ? t("vnCalendar.form.visibilityHintManager") : t("vnCalendar.form.visibilityHintMember")}</small>
    </label>
  );
}

function ReminderField({ form, onChange }) {
  const { t } = useTranslation();
  return (
    <label className="vn-reminder-field">
      {t("vnCalendar.form.reminder")}
      <select value={form.reminder_days} onChange={(event) => onChange("reminder_days", event.target.value)}>
        {REMINDER_DAYS.map((days) => <option key={days} value={days}>{t(`vnCalendar.form.reminderOption.${days}`)}</option>)}
      </select>
      <small>{t("vnCalendar.form.reminderHint")}</small>
    </label>
  );
}

// Form tạo/sửa lịch. State và lời gọi API nằm ở trang; `people` là kết quả useClanPeople.
export default function CalendarEventForm({ form, onChange, editing, saving, canCreateGlobal, people, onSubmit, onCancel }) {
  const { t } = useTranslation();
  return (
    <form className="vn-event-form" onSubmit={onSubmit}>
      <div className="vn-form-heading">
        <strong>{editing ? t("vnCalendar.editTitle") : t("vnCalendar.createTitle")}</strong>
        <span>{canCreateGlobal ? t("vnCalendar.form.managerHint") : t("vnCalendar.form.memberHint")}</span>
      </div>
      <input
        value={form.title}
        onChange={(event) => onChange("title", event.target.value)}
        placeholder={t("vnCalendar.form.titlePlaceholder")}
        aria-label={t("vnCalendar.form.titlePlaceholder")}
      />
      <div className="vn-event-form-row">
        <select aria-label={t("a11y.type")} value={form.type} onChange={(event) => onChange("type", event.target.value)}>
          {eventTypeOptions(form.type).map((type) => (
            <option key={type} value={type}>{t(`vnCalendar.types.${type}`, { defaultValue: type })}</option>
          ))}
        </select>
        <input aria-label={t("a11y.time")} type="time" value={form.time} onChange={(event) => onChange("time", event.target.value)} />
      </div>
      <VisibilityField form={form} onChange={onChange} canCreateGlobal={canCreateGlobal} />
      <ReminderField form={form} onChange={onChange} />
      <CalendarPersonFields form={form} onChange={onChange} people={people} />
      <textarea
        value={form.note}
        onChange={(event) => onChange("note", event.target.value)}
        placeholder={t("vnCalendar.form.notePlaceholder")}
        aria-label={t("vnCalendar.form.notePlaceholder")}
        rows={3}
      />
      <div className="vn-event-actions">
        <button type="button" onClick={onCancel}>{t("vnCalendar.form.cancel")}</button>
        <button type="submit" disabled={saving}>{editing ? t("vnCalendar.form.update") : t("vnCalendar.form.save")}</button>
      </div>
    </form>
  );
}
