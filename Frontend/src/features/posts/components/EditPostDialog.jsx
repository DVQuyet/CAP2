import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { updatePost } from "../../../api/memberService";
import useDialogFocus from "../../../shared/hooks/useDialogFocus.js";
import useDismissable from "../../../shared/hooks/useDismissable";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";

// Hộp sửa bài đăng. onSaved(values, result): result.status là "pending" khi bài phải duyệt lại.
export default function EditPostDialog({ post, onClose, onSaved }) {
  const { t } = useTranslation();
  const { requestClose, backdropProps } = useDismissable();
  const dialogRef = useRef(null);
  const handleKeyDown = useDialogFocus(dialogRef, { initialSelector: "input" });
  const [original] = useState({ description: post.description || "", content: post.content || "" });
  const [values, setValues] = useState(original);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // Đã sửa so với lúc mở thì hỏi lại trước khi đóng.
  const dirty = values.description !== original.description || values.content !== original.content;
  const setField = (field) => (event) => setValues((current) => ({ ...current, [field]: event.target.value }));

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      onSaved(values, await updatePost(post.id, values));
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
      setSaving(false);
    }
  };

  return (
    <div className="post-modal-backdrop" {...backdropProps(onClose, dirty)}>
      <section ref={dialogRef} className="post-modal post-compose-modal" role="dialog" aria-modal="true" aria-label={t("posts.modal.edit.title")} onKeyDown={handleKeyDown}>
        <header className="post-modal-head">
          <h2>{t("posts.modal.edit.title")}</h2>
          <button aria-label={t("common.close")} type="button" className="post-icon-btn" onClick={() => requestClose(onClose, dirty)}><span className="material-symbols-outlined">close</span></button>
        </header>
        <div className="post-compose-form">
          <label className="post-field">
            <span>{t("posts.modal.edit.titleField")}</span>
            <input value={values.description} onChange={setField("description")} />
          </label>
          <label className="post-field">
            <span>{t("posts.modal.edit.contentField")}</span>
            <textarea rows={6} value={values.content} onChange={setField("content")} />
          </label>
          {error ? <div className="post-form-message is-error" role="alert">{error}</div> : null}
          <div className="post-form-actions">
            <button type="button" className="post-secondary-btn" onClick={() => requestClose(onClose, dirty)}>{t("common.cancel")}</button>
            <button type="button" className="post-primary-btn" onClick={save} disabled={saving}>{t("common.save")}</button>
          </div>
        </div>
      </section>
    </div>
  );
}
