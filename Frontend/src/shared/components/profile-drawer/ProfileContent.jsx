import { useCallback } from "react";
import AvatarEditor from "./AvatarEditor";

function AvatarPreview({ t, avatarPreview, savedAvatar, openEditor }) {
  return (
    <button
      type="button"
      className="avatar-click-preview"
      onClick={openEditor}
      title={t("shared.profile.clickEditAvatar")}
    >
      {avatarPreview ? (
        <span
          className="avatar-preview-bg"
          style={{ backgroundImage: `url(${avatarPreview})` }}
          aria-label={t("shared.profile.avatar")}
        />
      ) : savedAvatar ? (
        <span
          className="avatar-preview-bg"
          style={{
            backgroundImage: `url(${savedAvatar})`,
          }}
          aria-label={t("shared.profile.avatar")}
        />
      ) : (
        <div className="avatar-empty-preview">
          <span className="material-symbols-outlined">add_a_photo</span>
          <p>{t("shared.profile.noAvatarSelected")}</p>
        </div>
      )}

      <span className="avatar-edit-hint">
        <span className="material-symbols-outlined">edit</span>
      </span>
    </button>
  );
}

function AvatarPicker({ t, avatar, savedAvatar }) {
  const { avatarPreview, setAvatarPreview, setAvatarEditorOpen, avatarPreparing, handleAvatarFileChange, removeAvatar } = avatar;
  const openEditor = useCallback(() => {
    const currentAvatar = avatarPreview || savedAvatar;
    if (currentAvatar) {
      if (!avatarPreview) setAvatarPreview(currentAvatar);
      setAvatarEditorOpen(true);
    }
  }, [avatarPreview, savedAvatar, setAvatarPreview, setAvatarEditorOpen]);

  return (
    <div className="avatar-picker-row">
      <AvatarPreview t={t} avatarPreview={avatarPreview} savedAvatar={savedAvatar} openEditor={openEditor} />
      <div className="avatar-picker-actions">
        <input
          id="avatar-file-input"
          type="file"
          accept="image/*"
          onChange={handleAvatarFileChange}
          disabled={avatarPreparing}
          hidden
        />

        <label htmlFor="avatar-file-input" className="avatar-choose-button">
          <span className="material-symbols-outlined">upload</span>
          {avatarPreparing ? t("shared.upload.compressing") : t("shared.profile.chooseAvatar")}
        </label>

        <button
          type="button"
          className="avatar-open-editor-button"
          onClick={openEditor}
          disabled={!avatarPreview && !savedAvatar}
        >
          <span className="material-symbols-outlined">crop</span>
          {t("shared.profile.adjustAvatar")}
        </button>

        {avatarPreview && (
          <button
            type="button"
            className="avatar-remove-button"
            onClick={removeAvatar}
          >
            {t("shared.profile.removeSelectedAvatar")}
          </button>
        )}

        <small>
          {t("shared.profile.avatarHelp")}
        </small>
      </div>
    </div>
  );
}

export default function ProfileContent({
  t, profile, savedAvatar, contentForm, updateContentField, avatar, loading, savingContent, submitProfileContent,
}) {
  return (
    <section className="profile-drawer-card">
      <div className="profile-drawer-card-title">
        <span className="material-symbols-outlined">photo_camera</span>
        <div>
          <h3>{t("shared.profile.photoBio")}</h3>
          <p>{t("shared.profile.photoBioHelp")}</p>
        </div>
      </div>

      {profile.moderation_status === "pending" && (
        <div className="profile-drawer-note">{t("shared.profile.pendingUpdate")}</div>
      )}

      <div className="profile-drawer-full avatar-upload-field">
        <span>{t("shared.profile.avatar")}</span>

        <AvatarPicker t={t} avatar={avatar} savedAvatar={savedAvatar} />

        {avatar.avatarEditorOpen && <AvatarEditor t={t} avatar={avatar} savedAvatar={savedAvatar} />}
      </div>

      <label className="profile-drawer-full">
        <span>{t("shared.profile.bio")}</span>
        <textarea
          name="bio"
          value={contentForm.bio}
          onChange={updateContentField}
          placeholder={t("shared.profile.bioPlaceholder")}
          rows={4}
        />
      </label>

      <button
        type="button"
        className="profile-drawer-secondary"
        onClick={submitProfileContent}
        disabled={loading || savingContent || profile.moderation_status === "pending"}
      >
        <span className="material-symbols-outlined">send</span>
        {savingContent ? t("common.submitting") : t("shared.profile.submitContent")}
      </button>
    </section>
  );
}
