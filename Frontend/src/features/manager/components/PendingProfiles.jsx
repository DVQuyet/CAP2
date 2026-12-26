import { mediaUrlFromId, withMediaAccess } from "../../../shared/utils/media";
import { avatarInitial, fullName } from "../utils/managerData";
import { isImageDataUrl, isImageUrl, truncateText } from "../model/pendingApprovals.js";

const getProfileAvatarPreviewUrl = (profile) => {
  if (profile?.pending_avatar_media_id) {
    return mediaUrlFromId(profile.pending_avatar_media_id);
  }

  if (isImageUrl(profile?.pending_avatar_url)) {
    return withMediaAccess(profile.pending_avatar_url);
  }

  return "";
};

function ProfileChanges({ profile, t }) {
  return (
    <div className="pending-pro-change-box">
      <p>
        <b>{t("manager.pending.items.newBio")}</b> {truncateText(profile.pending_bio || t("common.noChange"), 160)}
      </p>

      {getProfileAvatarPreviewUrl(profile) ? (
        <div className="pending-pro-profile-media">
          <b>{t("manager.pending.items.newPhoto")}</b>
          <a
            href={getProfileAvatarPreviewUrl(profile)}
            target="_blank"
            rel="noreferrer"
            className="pending-pro-profile-image-link"
          >
            <img
              src={getProfileAvatarPreviewUrl(profile)}
              alt={t("manager.pending.items.newPhoto")}
              className="pending-pro-profile-image"
            />
          </a>
        </div>
      ) : (
        <p>
          <b>{t("manager.pending.items.newPhoto")}</b> {t("common.noChange")}
        </p>
      )}

      {isImageDataUrl(profile.pending_avatar_url) && (
        <p className="pending-pro-muted">
          {t("manager.pending.items.base64Notice")}
        </p>
      )}
    </div>
  );
}

export function PendingProfiles({ filteredProfiles, actingId, approveProfile, rejectProfile, setPreviewProfile, t }) {
  return (
    <>
      {filteredProfiles.map((profile) => (
        <article key={profile.person_id} className="pending-pro-item">
          <div className="pending-pro-main">
            <div className="pending-pro-avatar">{avatarInitial(profile)}</div>

            <div className="pending-pro-info">
              <span className="pending-pro-type">{t("manager.pending.tabs.profiles")}</span>
              <h4>{fullName(profile)}</h4>

              <ProfileChanges profile={profile} t={t} />
            </div>
          </div>

          <div className="pending-pro-actions">
            <button
              className="pending-pro-btn pending-pro-btn-light"
              type="button"
              onClick={() => setPreviewProfile(profile)}
            >
              <span className="material-symbols-outlined">visibility</span>
              {t("common.preview")}
            </button>

            <button
              className="pending-pro-approve"
              type="button"
              disabled={actingId === `profile-${profile.person_id}`}
              onClick={() => approveProfile(profile)}
            >
              <span className="material-symbols-outlined">check_circle</span>
              {t("common.approve")}
            </button>

            <button
              className="pending-pro-reject"
              type="button"
              disabled={actingId === `profile-${profile.person_id}`}
              onClick={() => rejectProfile(profile.person_id)}
            >
              <span className="material-symbols-outlined">cancel</span>
              {t("common.reject")}
            </button>
          </div>
        </article>
      ))}

      {!filteredProfiles.length && (
        <div className="pending-pro-empty">
          <span className="material-symbols-outlined">verified</span>
          {t("manager.pending.empty.profiles")}
        </div>
      )}
    </>
  );
}

export function PendingProfilePreview({ previewProfile, setPreviewProfile, t }) {
  return (
    <div
      className="pending-pro-preview-overlay"
      onClick={() => setPreviewProfile(null)}
    >
      <div
        className="pending-pro-preview-modal"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="pending-pro-preview-head">
          <h3>{t("manager.pending.preview.title")}</h3>
          <button type="button" onClick={() => setPreviewProfile(null)} aria-label={t("common.close")}>
            ×
          </button>
        </div>

        <div className="pending-pro-preview-body">
          <p>
            <b>{t("common.member")}:</b> {fullName(previewProfile)}
          </p>

          <div className="pending-pro-preview-grid">
            <div>
              <h4>{t("manager.pending.preview.currentInfo")}</h4>

              <p>
                <b>{t("manager.pending.preview.currentBio")}</b>{" "}
                {previewProfile.current_bio || t("manager.pending.preview.noCurrentBio")}
              </p>

              {previewProfile.current_avatar_media_id ||
              previewProfile.current_avatar_url ? (
                <img
                  src={
                    previewProfile.current_avatar_media_id
                      ? mediaUrlFromId(previewProfile.current_avatar_media_id)
                      : withMediaAccess(previewProfile.current_avatar_url)
                  }
                  alt={t("manager.pending.preview.currentInfo")}
                  className="pending-pro-preview-image"
                />
              ) : (
                <p className="pending-pro-muted">{t("manager.pending.preview.noCurrentPhoto")}</p>
              )}
            </div>

            <div>
              <h4>{t("manager.pending.preview.newInfo")}</h4>

              <p>
                <b>{t("manager.pending.items.newBio")}</b>{" "}
                {previewProfile.pending_bio || t("manager.pending.items.noBioChange")}
              </p>

              {getProfileAvatarPreviewUrl(previewProfile) ? (
                <img
                  src={getProfileAvatarPreviewUrl(previewProfile)}
                  alt={t("manager.pending.preview.newInfo")}
                  className="pending-pro-preview-image"
                />
              ) : (
                <p className="pending-pro-muted">{t("manager.pending.items.noPhotoChange")}</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
