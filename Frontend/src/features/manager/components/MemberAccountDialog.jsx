import { useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import useDialogFocus from "../../../shared/hooks/useDialogFocus.js";
import { LoginFields, ProfileFields } from "./account/MemberAccountFields";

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
