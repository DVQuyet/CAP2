import { useRef } from "react";
import { useTranslation } from "react-i18next";
import "./ProfileDrawer.css";
import useDialogFocus from "../hooks/useDialogFocus.js";
import useProfileDrawer from "./profile-drawer/useProfileDrawer.js";
import ProfileBasicInfo from "./profile-drawer/ProfileBasicInfo";
import ProfileContent from "./profile-drawer/ProfileContent";
import ProfilePassword from "./profile-drawer/ProfilePassword";

function ProfileHeader({ t, avatarUrl, drawerRoleLabel, drawerTitle, loading, displayName, onClose }) {
  return (
    <div className="profile-drawer-top">
      <div className="profile-drawer-user">
        <div className="profile-drawer-avatar">
          {avatarUrl ? (
            <span
              className="profile-drawer-avatar-bg"
              style={{ backgroundImage: `url(${avatarUrl})` }}
              aria-label={t("shared.profile.avatar")}
            />
          ) : (
            <span className="material-symbols-outlined">person</span>
          )}
        </div>

        <div>
          <span className="profile-drawer-kicker">{drawerRoleLabel}</span>
          <h2>{drawerTitle}</h2>
          <p>{loading ? t("shared.profile.loadingInfo") : displayName}</p>
        </div>
      </div>

      <button type="button" className="profile-drawer-close" onClick={onClose} aria-label={t("auth.close")}>
        <span className="material-symbols-outlined">close</span>
      </button>
    </div>
  );
}

export default function ProfileDrawer({
  open,
  onClose,
  currentUser,
  setCurrentUser,
  roleLabel,
  title,
}) {
  const { t } = useTranslation();
  const drawerTitle = title || t("common.editProfile");
  const drawerRoleLabel = roleLabel || t("layout.familyMember");
  const drawerRef = useRef(null);
  const handleDrawerKeyDown = useDialogFocus(drawerRef, { open });
  const {
    displayName, avatarUrl, savedAvatar, shownMessage, loading, profile, avatar,
    basicForm, setBasicForm, savingBasic, saveBasicInfo,
    contentForm, updateContentField, savingContent, submitProfileContent,
    passwordForm, updatePasswordField, savingPassword, savePassword, requestClose,
  } = useProfileDrawer({ open, onClose, currentUser, setCurrentUser, t });

  if (!open) return null;

  return (
    <div className="profile-drawer-layer" role="presentation" onMouseDown={requestClose} data-no-translate="true">
      <aside
        className="profile-drawer-panel" ref={drawerRef} onKeyDown={handleDrawerKeyDown}
        role="dialog"
        aria-modal="true"
        aria-label={drawerTitle}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <ProfileHeader
          t={t}
          avatarUrl={avatarUrl}
          drawerRoleLabel={drawerRoleLabel}
          drawerTitle={drawerTitle}
          loading={loading}
          displayName={displayName}
          onClose={requestClose}
        />

        {shownMessage && <div className="profile-drawer-message">{shownMessage}</div>}

        <ProfileBasicInfo
          t={t}
          basicForm={basicForm}
          setBasicForm={setBasicForm} savedEmail={profile.email}
          loading={loading}
          savingBasic={savingBasic}
          saveBasicInfo={saveBasicInfo}
        />

        <ProfileContent
          t={t}
          profile={profile}
          savedAvatar={savedAvatar}
          contentForm={contentForm}
          updateContentField={updateContentField}
          avatar={avatar}
          loading={loading}
          savingContent={savingContent}
          submitProfileContent={submitProfileContent}
        />

        <ProfilePassword
          t={t}
          passwordForm={passwordForm}
          updatePasswordField={updatePasswordField}
          savingPassword={savingPassword}
          savePassword={savePassword}
        />
      </aside>
    </div>
  );
}
