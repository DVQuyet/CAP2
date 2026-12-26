import { useRef } from "react";
import ImageUpload from "../../../shared/components/ImageUpload";
import useDialogFocus from "../../../shared/hooks/useDialogFocus.js";
import useDismissable from "../../../shared/hooks/useDismissable";
import { getStoredUser } from "../../../shared/utils/auth";
import PostAIAssist from "./PostAIAssist";
import { uploadedPostMedia } from "../model/generalPosts.js";

function PostTypeTabs({ form, onChange, submitting, t }) {
  return (
    <div className="post-type-tabs" role="tablist" aria-label={t("posts.modal.create.tabs.ariaLabel")}>
      <button
        type="button"
        className={form.type === "media" ? "is-active" : ""}
        onClick={() => onChange("type", "media")}
        disabled={submitting}
      >
        <span className="material-symbols-outlined">perm_media</span>
        {t("posts.modal.create.tabs.media")}
      </button>
      <button
        type="button"
        className={form.type !== "media" ? "is-active" : ""}
        onClick={() => onChange("type", "story")}
        disabled={submitting}
      >
        <span className="material-symbols-outlined">history_edu</span>
        {t("posts.modal.create.tabs.story")}
      </button>
    </div>
  );
}

function PostFields({ form, onChange, submitting, t }) {
  return (
    <>
      <label className="post-field">
        <span>{t("posts.modal.create.fields.title")}</span>
        <input
          value={form.description}
          onChange={(event) => onChange("description", event.target.value)}
          placeholder={t("posts.modal.create.fields.titlePlaceholder")}
          maxLength={255}
          disabled={submitting}
        />
      </label>

      <label className="post-field">
        <span>{t("posts.modal.create.fields.content")}</span>
        <textarea
          rows={8}
          value={form.content}
          onChange={(event) => onChange("content", event.target.value)}
          placeholder={t("posts.modal.create.fields.contentPlaceholder")}
          disabled={submitting}
        />
      </label>

      {form.type === "media" && (
        <ImageUpload
          value={form.image_url}
          disabled={submitting}
          label={t("posts.modal.create.fields.uploadLabel")}
          accept="image/*,video/*"
          allowVideo
          usageType="post_image"
          onUploadSuccess={(url, result = {}) => {
            const { mediaUrl, mimeType } = uploadedPostMedia(url, result);
            onChange("image_url", mediaUrl);
            onChange("media_type", mimeType);
          }}
        />
      )}
    </>
  );
}

// Bài của admin và quản lý đăng ngay, không qua duyệt.
const postsNeedReview = () => ![1, 2].includes(Number(getStoredUser()?.role_id));

export default function AddPostModal({ form, error, notice, submitting, onChange, onClose, onSubmit, initialEventId = "", t }) {
  const { requestClose, backdropProps } = useDismissable();
  // Có nội dung đang soạn thì hỏi lại trước khi đóng.
  const dirty = Boolean(form.description?.trim() || form.content?.trim() || form.image_url);
  const handleClose = () => requestClose(onClose, dirty);
  const dialogRef = useRef(null);
  const handleKeyDown = useDialogFocus(dialogRef, { initialSelector: "input" });
  return (
    <div className="post-modal-backdrop" {...backdropProps(onClose, dirty)}>
      <section ref={dialogRef} onKeyDown={handleKeyDown} className="post-modal post-compose-modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
        <header className="post-modal-head">
          <div>
            <h2>{t("posts.modal.create.title")}</h2>
            <p>{t(postsNeedReview() ? "posts.modal.create.subtitle" : "posts.modal.create.subtitleManager")}</p>
          </div>
          <button type="button" className="post-icon-btn" onClick={handleClose} aria-label={t("common.close")}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </header>

        <form className="post-compose-form" onSubmit={onSubmit}>
          <PostTypeTabs form={form} onChange={onChange} submitting={submitting} t={t} />

          <PostAIAssist
            hasContent={Boolean(form.description?.trim() || form.content?.trim())}
            disabled={submitting}
            initialEventId={initialEventId}
            onDraft={({ title, content }) => {
              onChange("description", title.slice(0, 255));
              onChange("content", content);
            }}
          />

          <PostFields form={form} onChange={onChange} submitting={submitting} t={t} />

          {(error || notice) && <div className={`post-form-message ${error ? "is-error" : "is-success"}`}>{error || notice}</div>}

          <div className="post-modal-actions">
            <button type="button" className="post-secondary-btn" onClick={handleClose} disabled={submitting}>
              {t("common.cancel")}
            </button>
            <button type="submit" className="post-primary-btn" disabled={submitting}>
              {submitting ? t("common.submitting") : t("posts.modal.create.submit")}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
