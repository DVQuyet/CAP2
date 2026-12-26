import { BasicProfileSection, PasswordSection, ProfileContentSection, ProfileRelationsSection } from "../components/MemberProfileSections";
import useMemberProfile from "../hooks/useMemberProfile.js";
import { personName } from "../model/profileText.js";
import { resolveImageUrl } from "../../../shared/utils/media";
import "./MemberDashboard.css";

export default function MemberProfile() {
  const form = useMemberProfile();
  const { t, profile, loading, shownError, notice, contentForm } = form;

  if (loading) {
    return (
      <div className="member-portal-page">
        <section className="member-panel">
          <div className="member-empty">{t("member.profile.messages.loading")}</div>
        </section>
      </div>
    );
  }

  return (
    <div className="member-portal-page">
      {(shownError || notice) && <div className={`member-alert ${shownError ? "is-error" : "is-success"}`}>{shownError || notice}</div>}

      <section className="member-hero-panel">
        <div>
          <span className="member-kicker">{t("member.profile.title")}</span>
          <h1>{personName(profile, t)}</h1>
          <p>{t("member.profile.subtitle")}</p>
        </div>
        {(() => {
  const avatarSrc = resolveImageUrl({
    mediaId: contentForm.avatar_media_id,
    avatar_url: contentForm.avatar_url,
  });

  return avatarSrc ? (
    <img className="member-profile-avatar" src={avatarSrc} alt="" />
  ) : null;
})()}
      </section>

      <div className="member-content-grid">
        <BasicProfileSection {...form} />

        <ProfileContentSection {...form} />
      </div>

      <div className="member-content-grid">
        <ProfileRelationsSection {...form} />

        <PasswordSection {...form} />
      </div>
    </div>
  );
}
