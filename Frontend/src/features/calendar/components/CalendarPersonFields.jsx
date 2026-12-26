import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { personOptions } from "../model/eventForm.js";

function personLabel(option, t) {
  const hint = [
    option.generation ? t("vnCalendar.form.personGeneration", { generation: option.generation }) : "",
    option.birthYear,
  ].filter(Boolean).join(", ");
  const name = option.name || t("vnCalendar.form.personFallback", { id: option.id });
  return hint ? `${name} (${hint})` : name;
}

// Người được gắn với lịch và lựa chọn lặp hằng năm.
export default function CalendarPersonFields({ form, onChange, people }) {
  const { t } = useTranslation();
  const options = useMemo(() => personOptions(people.data, form.person_id), [people.data, form.person_id]);

  return (
    <>
      <label className="vn-reminder-field">
        {t("vnCalendar.form.person")}
        <select value={form.person_id} aria-busy={people.loading} onChange={(event) => onChange("person_id", event.target.value)}>
          <option value="">{t("vnCalendar.form.personNone")}</option>
          {options.map((option) => <option key={option.id} value={option.id}>{personLabel(option, t)}</option>)}
        </select>
        <small>{people.loading ? t("vnCalendar.form.personLoading") : t("vnCalendar.form.personHint")}</small>
      </label>
      {people.error ? (
        <div className="vn-calendar-status" role="alert">
          {friendlyErrorMessage(people.error, t)}
          <button type="button" className="state-action" onClick={people.reload}>{t("common.states.retry")}</button>
        </div>
      ) : null}
      <label className="vn-repeat-field">
        <input type="checkbox" checked={form.repeat_yearly} onChange={(event) => onChange("repeat_yearly", event.target.checked)} />
        <span>
          {t("vnCalendar.form.repeatYearly")}
          <small>{t("vnCalendar.form.repeatYearlyHint")}</small>
        </span>
      </label>
    </>
  );
}
