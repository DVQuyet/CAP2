function AvatarFrame({ t, avatar, savedAvatar }) {
  const { avatarPreview, avatarZoom, avatarPosition, handleAvatarDrag } = avatar;

  return (
    <div
      className="avatar-edit-frame avatar-edit-frame-large"
      onMouseDown={handleAvatarDrag}
      onMouseMove={(event) => {
        if (event.buttons === 1) {
          handleAvatarDrag(event);
        }
      }}
      onTouchMove={(event) => {
        const touch = event.touches?.[0];

        if (!touch) return;

        handleAvatarDrag({
          currentTarget: event.currentTarget,
          clientX: touch.clientX,
          clientY: touch.clientY,
        });
      }}
    >
      {avatarPreview ? (
        <img
          src={avatarPreview}
          alt={t("shared.profile.avatar")}
          style={{
            transform: `scale(${avatarZoom})`,
            transformOrigin: `${avatarPosition.x}% ${avatarPosition.y}%`,
          }}
        />
      ) : savedAvatar ? (
        <img
          src={savedAvatar}
          alt={t("shared.profile.avatar")}
        />
      ) : (
        <div className="avatar-empty-preview">
          <span className="material-symbols-outlined">add_a_photo</span>
          <p>{t("shared.profile.noAvatarSelected")}</p>
        </div>
      )}
    </div>
  );
}

export default function AvatarEditor({ t, avatar, savedAvatar }) {
  const { avatarZoom, setAvatarZoom, setAvatarEditorOpen, handleApplyAvatarEdit } = avatar;

  return (
    <div className="avatar-editor-modal" role="dialog" aria-modal="true">
      <div
        className="avatar-editor-backdrop"
        onClick={() => setAvatarEditorOpen(false)}
      />

      <div className="avatar-editor-box">
        <div className="avatar-editor-header">
          <div>
            <h3>{t("shared.profile.editAvatar")}</h3>
            <p>{t("shared.profile.editAvatarHelp")}</p>
          </div>

          <button
            type="button"
            className="avatar-editor-close"
            onClick={() => setAvatarEditorOpen(false)}
            aria-label={t("auth.close")}
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <AvatarFrame t={t} avatar={avatar} savedAvatar={savedAvatar} />

        <div className="avatar-zoom-control">
          <span>{t("shared.upload.zoom")}</span>
          <input aria-label={t("shared.upload.zoom")}
            type="range"
            min="1"
            max="2.5"
            step="0.1"
            value={avatarZoom}
            onChange={(event) => setAvatarZoom(Number(event.target.value))}
          />
        </div>

        <div className="avatar-editor-actions">
          <label htmlFor="avatar-file-input" className="avatar-choose-button">
            <span className="material-symbols-outlined">image</span>
            {t("shared.upload.changeImage")}
          </label>

          <button
            type="button"
            className="avatar-apply-button"
            onClick={handleApplyAvatarEdit}
          >
            <span className="material-symbols-outlined">check</span>
            {t("shared.profile.apply")}
          </button>
        </div>
      </div>
    </div>
  );
}
