import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { updateMemory } from "../../../api/memberService";
import useDialogFocus from "../../../shared/hooks/useDialogFocus.js";
import useDismissable from "../../../shared/hooks/useDismissable";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";

// Hộp sửa kỉ niệm. onSaved(values, result): result.status là "pending" khi kỉ niệm phải duyệt lại.
export default function EditMemoryDialog({ memory, onClose, onSaved }) {
  const { t } = useTranslation();
  const { requestClose, backdropProps } = useDismissable();
  const dialogRef = useRef(null);
  const handleKeyDown = useDialogFocus(dialogRef, { initialSelector: "input" });
  const [original] = useState({ title: memory.title || "", content: memory.content || "" });
  const [values, setValues] = useState(original);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // Đã sửa so với lúc mở thì hỏi lại trước khi đóng.
  const dirty = values.title !== original.title || values.content !== original.content;
  const setField = (field) => (event) => setValues((current) => ({ ...current, [field]: event.target.value }));

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      onSaved(values, await updateMemory(memory.id, values));
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
      setSaving(false);
    }
  };

  return (
    <div className="memory-edit-overlay" {...backdropProps(onClose, dirty)}>
      <div ref={dialogRef} className="memory-edit-modal" role="dialog" aria-modal="true" aria-label={t("timeCapsule.edit.title")} onKeyDown={handleKeyDown}>
        <h3>{t("timeCapsule.edit.title")}</h3>
        <label>
          <span>{t("timeCapsule.edit.titleField")}</span>
          <input value={values.title} onChange={setField("title")} />
        </label>
        <label>
          <span>{t("timeCapsule.edit.contentField")}</span>
          <textarea rows={4} value={values.content} onChange={setField("content")} />
        </label>
        {error ? <div className="time-capsule-alert is-error" role="alert">{error}</div> : null}
        <div className="memory-edit-actions">
          <button type="button" className="time-capsule-secondary" onClick={() => requestClose(onClose, dirty)}>{t("common.cancel")}</button>
          <button type="button" className="time-capsule-primary" onClick={save} disabled={saving}>{t("common.save")}</button>
        </div>
      </div>
    </div>
  );
}
