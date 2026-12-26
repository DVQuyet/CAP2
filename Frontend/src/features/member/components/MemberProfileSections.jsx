import ImageUpload from "../../../shared/components/ImageUpload";
import HometownInput from "../../../shared/components/HometownInput";
import BiographyDraftDialog from "../../../shared/components/BiographyDraftDialog";
import { personName, profileStatusText } from "../model/profileText.js";

export function BasicProfileSection({
  t, profile, basicForm, setBasicForm, saveBasicProfile, savingBasic,
}) {
  return (
    <section className="member-panel">
      <div className="member-panel-header">
        <div>
          <h2>{t("member.profile.basicInfo.title")}</h2>
          <p>{t("member.profile.basicInfo.subtitle")}</p>
        </div>
      </div>
      <form className="member-form" onSubmit={saveBasicProfile}>
        <div className="member-form-grid">
          <label className="member-label">
            {t("member.profile.basicInfo.fields.surname")}
            <input value={basicForm.surname} onChange={(event) => setBasicForm((current) => ({ ...current, surname: event.target.value }))} />
          </label>
          <label className="member-label">
            {t("member.profile.basicInfo.fields.middleName")}
            <input value={basicForm.middle_name} onChange={(event) => setBasicForm((current) => ({ ...current, middle_name: event.target.value }))} />
          </label>
          <label className="member-label">
            {t("member.profile.basicInfo.fields.firstName")}
            <input value={basicForm.first_name} onChange={(event) => setBasicForm((current) => ({ ...current, first_name: event.target.value }))} />
          </label>
          <label className="member-label">
            {t("member.profile.basicInfo.fields.generation")}
            <input
              type="number"
              min={1}
              value={basicForm.generation}
              onChange={(event) => setBasicForm((current) => ({ ...current, generation: event.target.value }))}
            />
          </label>
          <label className="member-label member-form-full">
            {t("member.profile.basicInfo.fields.email")}
            <input type="email" value={basicForm.email} onChange={(event) => setBasicForm((current) => ({ ...current, email: event.target.value }))} />
          </label>
          <label className="member-label member-form-full">
            {t("member.profile.basicInfo.fields.hometown")}
            <HometownInput value={basicForm.hometown} onChange={(event) => setBasicForm((current) => ({ ...current, hometown: event.target.value }))} />
          </label>
        </div>
        <button className="member-btn member-btn-primary" type="submit" disabled={savingBasic || !profile.person_id}>
          {t("member.profile.basicInfo.submit")}
        </button>
      </form>
    </section>
  );
}

export function ProfileContentSection({
  t, profile, contentForm, setContentForm, saveContentForReview, savingContent, biographyOpen, setBiographyOpen,
}) {
  return (
    <section className="member-panel">
      <div className="member-panel-header">
        <div>
          <h2>{t("member.profile.mediaBio.title")}</h2>
          <p>
            {t("member.profile.mediaBio.statusLabel")} <span className={`member-status status-${profile.moderation_status || "none"}`}>{profileStatusText(profile.moderation_status, t)}</span>
          </p>
        </div>
      </div>
      <form className="member-form" onSubmit={saveContentForReview}>
        <ImageUpload
          label={t("member.profile.mediaBio.uploadLabel")}
          value={contentForm.avatar_url}
          usageType="pending_avatar"
          onUploadSuccess={(url, file) =>
            setContentForm((current) => ({
              ...current,
              avatar_url: url,
              avatar_media_id: file?.mediaId || file?.media_id || null,
            }))
          }
        />
        <label className="member-label">
          {t("member.profile.mediaBio.urlLabel")}
          <input value={contentForm.avatar_url} onChange={(event) => setContentForm((current) => ({ ...current, avatar_url: event.target.value, avatar_media_id: null }))} />
        </label>
        <label className="member-label">
          {t("member.profile.mediaBio.bioLabel")}
          <textarea rows={5} value={contentForm.bio} onChange={(event) => setContentForm((current) => ({ ...current, bio: event.target.value }))} />
        </label>
        {profile.person_id ? (
          <button type="button" className="bio-draft-trigger" onClick={() => setBiographyOpen(true)}>
            <span className="material-symbols-outlined" aria-hidden="true">auto_awesome</span>
            {t("biographyDraft.open")}
          </button>
        ) : null}
        {biographyOpen ? (
          <BiographyDraftDialog
            personId={profile.person_id}
            onClose={() => setBiographyOpen(false)}
            onUse={(draft) => {
              setContentForm((current) => ({ ...current, bio: draft }));
              setBiographyOpen(false);
            }}
          />
        ) : null}
        {profile.moderation_reason && <div className="member-empty">{t("member.profile.mediaBio.moderationNote", { reason: profile.moderation_reason })}</div>}
        <button className="member-btn member-btn-primary" type="submit" disabled={savingContent || profile.moderation_status === "pending" || !profile.person_id}>
          {t("member.profile.mediaBio.submit")}
        </button>
      </form>
    </section>
  );
}

export function ProfileRelationsSection({
  t, profile, relationForm, setRelationForm, relationCandidates, childCandidates, selectedChildren, toggleChild,
  saveRelations, savingRelations,
}) {
  return (
    <section className="member-panel">
      <div className="member-panel-header">
        <div>
          <h2>{t("member.profile.relations.title")}</h2>
          <p>{t("member.profile.relations.subtitle")}</p>
        </div>
      </div>
      <div className="member-empty">
        {t("member.profile.relations.lockedNote")}
      </div>
      <form className="member-form" onSubmit={saveRelations} style={{ display: "none" }}>
        <label className="member-label">
          {t("member.profile.relations.spouse")}
          <select value={relationForm.spouse_id} onChange={(event) => setRelationForm((current) => ({ ...current, spouse_id: event.target.value }))}>
            <option value="">{t("member.profile.relations.unselected")}</option>
            {relationCandidates.map((member) => (
              <option key={member.id} value={member.id}>
                {personName(member, t)} (ID {member.id})
              </option>
            ))}
          </select>
        </label>
        <div className="member-label">
          {t("member.profile.relations.children")}
          <div className="member-checkbox-list">
            {childCandidates.length === 0 ? (
              <div className="member-empty">{t("member.profile.relations.empty")}</div>
            ) : (
              childCandidates.map((member) => (
                <label className="member-checkbox-row" key={member.id}>
                  <input type="checkbox" checked={selectedChildren.has(Number(member.id))} onChange={() => toggleChild(member.id)} />
                  <span>{personName(member, t)} (ID {member.id})</span>
                </label>
              ))
            )}
          </div>
        </div>
        <button className="member-btn member-btn-primary" type="submit" disabled={savingRelations || !profile.person_id}>
          {t("member.profile.relations.submit")}
        </button>
      </form>
    </section>
  );
}

export function PasswordSection({
  t, passwordForm, setPasswordForm, savePassword, savingPassword,
}) {
  return (
    <section className="member-panel">
      <div className="member-panel-header">
        <div>
          <h2>{t("member.profile.password.title")}</h2>
          <p>{t("member.profile.password.subtitle")}</p>
        </div>
      </div>
      <form className="member-form" onSubmit={savePassword}>
        <label className="member-label">
          {t("member.profile.password.fields.current")}
          <input
            type="password"
            value={passwordForm.current}
            onChange={(event) => setPasswordForm((current) => ({ ...current, current: event.target.value }))}
            autoComplete="current-password"
          />
        </label>
        <label className="member-label">
          {t("member.profile.password.fields.next")}
          <input
            type="password"
            value={passwordForm.next}
            onChange={(event) => setPasswordForm((current) => ({ ...current, next: event.target.value }))}
            autoComplete="new-password"
          />
        </label>
        <label className="member-label">
          {t("member.profile.password.fields.confirm")}
          <input
            type="password"
            value={passwordForm.confirm}
            onChange={(event) => setPasswordForm((current) => ({ ...current, confirm: event.target.value }))}
            autoComplete="new-password"
          />
        </label>
        <button className="member-btn member-btn-primary" type="submit" disabled={savingPassword}>
          {t("member.profile.password.submit")}
        </button>
      </form>
    </section>
  );
}
