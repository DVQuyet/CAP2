import { useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import DateInput from "../../../shared/components/DateInput";
import useDialogFocus from "../../../shared/hooks/useDialogFocus.js";
import { formatLunarFullFromSolar } from "../../../shared/utils/lunarCalendar";

function MemberField({ form, onChange, name, label, type = "text", children, wide, ...props }) {
  const { t } = useTranslation();
  const id = useId();
  const value = form[name];
  const control = { id, name, value, onChange, className: "mgr-field", ...props };
  const lunar = type === "date" && formatLunarFullFromSolar(value, t("vnCalendar.leap"));

  let field;
  if (children) field = <select {...control}>{children}</select>;
  else if (type === "date") field = <DateInput {...control} />;
  else if (type === "textarea") field = <textarea {...control} className="mgr-field mgr-fieldTextarea" />;
  else field = <input {...control} type={type} />;

  return (
    <div className={wide ? "account-field member-pro-full" : "account-field"}>
      <label htmlFor={id}>{label}</label>
      {field}
      {lunar && <small className="mgr-lunarHint">{t("vnCalendar.lunar")}: {lunar}</small>}
    </div>
  );
}

function LoginFields({ editing, canAssignManager, ...fields }) {
  const { t } = useTranslation();
  if (!editing) {
    return (
      <>
        <MemberField {...fields} name="email" type="email" label={t("manager.accounts.form.placeholderEmail")} />
        <MemberField {...fields} name="password" type="password" label={t("manager.accounts.form.placeholderPassword")} />
      </>
    );
  }

  return (
    <>
      <MemberField {...fields} name="email" type="email" label={t("admin.accounts.modal.fields.email")} />
      <MemberField {...fields} name="status" label={t("a11y.status")}>
        <option value="active">{t("common.status.active")}</option>
        <option value="pending">{t("common.status.pending")}</option>
        <option value="rejected">{t("common.status.rejected")}</option>
      </MemberField>
      {canAssignManager && (
        <MemberField {...fields} name="role_id" label={t("a11y.role")}>
          <option value="3">{t("invitation.role.member")}</option>
          <option value="2">{t("invitation.role.manager")}</option>
        </MemberField>
      )}
      <MemberField {...fields} name="new_password" type="password" label={t("admin.accounts.modal.fields.passwordEdit")} />
    </>
  );
}

function ProfileFields({ editing, isAdmin, ...fields }) {
  const { t } = useTranslation();
  return (
    <>
      <MemberField {...fields} name="surname" label={t("manager.accounts.form.placeholderSurname")} />
      <MemberField {...fields} name="middle_name" label={t("manager.accounts.form.placeholderMiddleName")} />
      <MemberField {...fields} name="first_name" label={t("manager.accounts.form.placeholderFirstName")} required={!editing} />
      <MemberField {...fields} name="gender" label={t("common.gender")}>
        <option value="1">{t("manager.accounts.form.genderMale")}</option>
        <option value="2">{t("manager.accounts.form.genderFemale")}</option>
        <option value="">{t("manager.accounts.form.genderUnknown")}</option>
      </MemberField>
      <MemberField {...fields} name="generation" type="number" min="1" label={t("manager.accounts.form.placeholderGeneration")} />
      <MemberField {...fields} name="birth_date" type="date" label={t("manager.accounts.form.placeholderBirthDate")} />
      {editing && (
        <>
          <MemberField {...fields} name="is_living" label={t("manager.accounts.form.livingStatus")}>
            <option value="1">{t("manager.accounts.form.statusLiving")}</option>
            <option value="0">{t("manager.accounts.form.statusDead")}</option>
          </MemberField>
          <MemberField {...fields} name="death_date" type="date" disabled={fields.form.is_living === "1"}
            label={t("manager.accounts.form.placeholderDeathDate")} />
          <MemberField {...fields} name="branch" type="number" label={t("manager.accounts.form.branch")} />
        </>
      )}
      <MemberField {...fields} name="hometown" wide={!editing} label={t("manager.accounts.form.placeholderHometown")} />
      {!editing && isAdmin && <MemberField {...fields} name="clan_id" type="number" label={t("auth.register.clanId")} />}
      {editing && (
        <>
          <MemberField {...fields} name="phone" label={t("common.phone")} />
          <MemberField {...fields} name="people_email" type="email" label={t("manager.accounts.form.contactEmail")} />
          <MemberField {...fields} name="address" label={t("common.address")} />
          <MemberField {...fields} name="avatar_url" label={t("tree.inspector.fields.avatarUrl")} />
          <MemberField {...fields} name="bio" type="textarea" label={t("member.profile.mediaBio.bioLabel")} />
          <MemberField {...fields} name="note" type="textarea" label={t("manager.accounts.form.note")} />
        </>
      )}
    </>
  );
}

export default function MemberAccountDialog({
  accountId, form, onChange, onSubmit, onClose, saving, isAdmin, canAssignManager,
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const dialogRef = useRef(null);
  const handleKeyDown = useDialogFocus(dialogRef, { initialSelector: "input, select" });
  const editing = Boolean(accountId);
  const fields = { form, onChange, editing };

  return (
    <div className="mgr-modalOverlay ui-account-overlay" role="presentation" onClick={() => !saving && onClose()}>
      <form
        ref={dialogRef}
        onKeyDown={handleKeyDown}
        className={`mgr-modal member-pro-modal ${editing ? "" : "member-pro-create-modal"}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        noValidate={editing}
        onSubmit={(event) => { event.preventDefault(); if (!saving) onSubmit(); }}
        onClick={(event) => event.stopPropagation()}
      >
        <button className="mgr-modalClose" type="button" aria-label={t("common.close")} onClick={onClose} disabled={saving}>
          ×
        </button>
        <h2 className="mgr-modalTitle" id={titleId}>
          {editing ? `${t("manager.accounts.form.editTitle")} #${accountId}` : t("manager.accounts.form.createTitle")}
        </h2>
        <p className="mgr-modalMeta">
          {editing ? t("manager.accounts.form.editDescription") : t("manager.accounts.form.createDescription")}
        </p>
        <div className={editing ? "mgr-overviewFormGrid mgr-modalGrid" : "member-pro-form-grid"}>
          <LoginFields {...fields} canAssignManager={canAssignManager} />
          <ProfileFields {...fields} isAdmin={isAdmin} />
        </div>
        <div className="mgr-modalActions">
          <button className="mgr-btnPrimary" type="submit" disabled={saving}>
            {saving ? t("manager.accounts.actions.saving") : editing ? t("common.saveChanges") : t("manager.accounts.actions.addMember")}
          </button>
          <button className="mgr-btnGhost" type="button" onClick={onClose} disabled={saving}>
            {t("common.close")}
          </button>
        </div>
      </form>
    </div>
  );
}
