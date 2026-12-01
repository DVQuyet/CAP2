import { useId } from "react";
import { useTranslation } from "react-i18next";
import { FieldContext } from "./fieldContext";
import { cx, describedBy, fieldIds } from "./uiUtils";

// Nhãn + ô nhập + gợi ý + lỗi. Các ô con (Input/Select/Textarea) tự nhận id, aria-describedby, aria-invalid.
//   <Field label="Họ và tên" hint="Như trên giấy khai sinh" error={err} required><Input /></Field>
// busy: ô con bị khóa đúng trường trong lúc lưu và có dòng tiến trình; không đổi bố cục.
export default function Field({ label, hint, error, required = false, busy = false, id, className, children }) {
  const { t } = useTranslation();
  const auto = useId();
  const ids = fieldIds(id || `ui-field-${auto.replace(/:/g, "")}`);
  const describedby = describedBy({ ids, hasHint: Boolean(hint), hasError: Boolean(error) });
  const value = { id: ids.control, describedby, invalid: Boolean(error), required, busy };
  return (
    <FieldContext.Provider value={value}>
      <div className={cx("ui-field", error && "ui-field--error", busy && "ui-field--busy", className)}>
        {label ? (
          <label className="ui-field__label" htmlFor={ids.control}>
            {label}
            {required ? <span className="ui-field__required" title={t("ui.required")} aria-hidden="true"> *</span> : null}
          </label>
        ) : null}
        {children}
        {hint ? <p className="ui-field__hint" id={ids.hint}>{hint}</p> : null}
        {error ? <p className="ui-field__error" id={ids.error}>{error}</p> : null}
        <p className="ui-field__progress" role="status">{busy ? t("ui.busy") : ""}</p>
      </div>
    </FieldContext.Provider>
  );
}
