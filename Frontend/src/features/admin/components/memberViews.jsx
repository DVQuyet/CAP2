import { buttonLikeProps } from "../../../shared/utils/a11yClick";
import { formatDate } from "../../../shared/utils/dateFormat";
import { accountName } from "../utils/accountSearch.js";
import { FOLDERS_PER_PAGE, roleLabel, statusLabel } from "../model/memberAccounts.js";
import { Pagination } from "./MemberAccounts.jsx";

export function renderClanFolders({
  clanSearchTerm, setClanSearchTerm, pagedClanCards, openClanFolder,
  currentFolderPage, filteredClanCards, setCurrentFolderPage, t,
}) {
  return (
    <>
      <div className="premium-toolbar">
        <div className="search-box-premium">
          <span className="material-symbols-outlined">search</span>
          <input
            type="text"
            placeholder={t("admin.accounts.folders.searchPlaceholder")}
            value={clanSearchTerm}
            onChange={(e) => setClanSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <div className="clan-folder-grid">
        {pagedClanCards.map((clan) => (
          <div {...buttonLikeProps}
            key={clan.id}
            className="clan-folder-card"
            onClick={() => openClanFolder(clan.id)}
          >
            <div className="folder-icon">
                <span className="material-symbols-outlined">{clan.is_admin_folder ? "admin_panel_settings" : "folder_shared"}</span>
                <span className="count-badge">{clan.member_count || 0}</span>
            </div>
            <div className="folder-info">
                <h3>{clan.clan_name}</h3>
                <p>{clan.is_admin_folder ? t("admin.accounts.folders.adminSubtitle") : t("admin.accounts.folders.countLabel", { count: clan.member_count })}</p>
            </div>
          </div>
        ))}
      </div>

      <Pagination
        currentPage={currentFolderPage}
        totalItems={filteredClanCards.length}
        itemsPerPage={FOLDERS_PER_PAGE}
        onPageChange={setCurrentFolderPage}
        t={t}
      />

      {filteredClanCards.length === 0 && (
        <div className="empty-container">
          <span className="material-symbols-outlined">folder_off</span>
          <p>{t("admin.accounts.folders.empty")}</p>
        </div>
      )}
    </>
  );
}

export function renderAccountRows({ pagedAccounts, i18n, openEdit, handleDelete, t }) {
  return pagedAccounts.map((a) => (
    <tr key={a.account_id}>
      <td data-label={t("admin.accounts.table.cols.account")}>
        <div className="user-cell">
          <div className="user-avatar-circle">{accountName(a, t).charAt(0).toUpperCase()}</div>
          <div className="user-info-text">
            <span className="user-name">{accountName(a, t)}</span>
            <span className="user-email">{a.email}</span>
          </div>
        </div>
      </td>
      <td data-label={t("admin.accounts.table.cols.role")}><span className="role-tag">{roleLabel(a.role_id, t)}</span></td>
      <td data-label={t("admin.accounts.table.cols.status")}><span className={`status-pill ${a.status || "active"}`}>{statusLabel(a.status, t)}</span></td>
      <td data-label={t("admin.accounts.table.cols.createdAt")}>{a.created_at ? formatDate(a.created_at, i18n) : "-"}</td>
      <td data-label={t("admin.accounts.table.cols.actions")} className="text-right">
        <div className="action-buttons-grid">
          <button className="action-btn-circle" title={t("admin.accounts.actions.edit")} aria-label={t("admin.accounts.actions.edit")} onClick={() => openEdit(a)}>
            <span className="material-symbols-outlined">edit</span>
          </button>
          {Number(a.role_id) !== 1 && (
            <button className="action-btn-circle delete" title={t("admin.accounts.actions.delete")} aria-label={t("admin.accounts.actions.delete")} onClick={() => handleDelete(a)}>
              <span className="material-symbols-outlined">delete</span>
            </button>
          )}
        </div>
      </td>
    </tr>
  ));
}

export function renderAccountForm({
  backdropProps, closeFormModal, isFormDirty, handleSave, form, setForm,
  requestClose, selectedClan, clans, saving, t,
}) {
  return (
    <div className="admin-modal-backdrop" {...backdropProps(closeFormModal, isFormDirty)}>
      <form className="admin-account-modal" role="dialog" aria-modal="true" aria-labelledby="admin-account-title" onSubmit={handleSave} onMouseDown={(e) => e.stopPropagation()}>
        <div className="admin-modal-head">
          <div>
            <h3 id="admin-account-title">{form.account_id ? t("admin.accounts.modal.editTitle") : t("admin.accounts.modal.addTitle")}</h3>
            <p>{form.account_id ? t("admin.accounts.modal.editSubtitle") : t("admin.accounts.modal.addSubtitle")}</p>
          </div>
          <button type="button" className="modal-close-btn" aria-label={t("common.close")} onClick={() => requestClose(closeFormModal, isFormDirty)}>×</button>
        </div>

        <div className="admin-form-grid">
          <label>{t("admin.accounts.modal.fields.email")}<input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label>{form.account_id ? t("admin.accounts.modal.fields.passwordEdit") : t("admin.accounts.modal.fields.password")}<input required={!form.account_id} type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
          <label>{t("admin.accounts.modal.fields.displayName")}<input value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} /></label>
          <label>{t("admin.accounts.modal.fields.surname")}<input value={form.surname} onChange={(e) => setForm({ ...form, surname: e.target.value })} /></label>
          <label>{t("admin.accounts.modal.fields.middleName")}<input value={form.middle_name} onChange={(e) => setForm({ ...form, middle_name: e.target.value })} /></label>
          <label>{t("admin.accounts.modal.fields.firstName")}<input value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} /></label>
          <label>{t("admin.accounts.modal.fields.role")}<select value={form.role_id} onChange={(e) => setForm({ ...form, role_id: e.target.value, clan_id: e.target.value === "1" ? "" : form.clan_id })}>{selectedClan === "admin" || form.role_id === "1" ? <option value="1">{t("admin.accounts.roles.admin")}</option> : null}<option value="2">{t("admin.accounts.roles.manager")}</option><option value="3">{t("admin.accounts.roles.member")}</option></select></label>
          <label>{t("admin.accounts.modal.fields.status")}<select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="active">{t("common.active")}</option><option value="pending">{t("common.pending")}</option><option value="rejected">{t("common.rejected")}</option></select></label>
          {form.role_id !== "1" && <label className="admin-form-full">{t("admin.accounts.modal.fields.clan")}<select value={form.clan_id} onChange={(e) => setForm({ ...form, clan_id: e.target.value })}><option value="">{t("admin.accounts.table.unassigned")}</option>{clans.map((c) => <option key={c.id} value={c.id}>{c.clan_name}</option>)}</select></label>}
        </div>

        <div className="admin-modal-actions">
          <button type="button" className="admin-secondary-btn" onClick={() => requestClose(closeFormModal, isFormDirty)}>{t("admin.accounts.modal.actions.cancel")}</button>
          <button type="submit" className="admin-primary-btn" disabled={saving}>
            {saving ? t("admin.accounts.modal.actions.saving") : t("admin.accounts.modal.actions.save")}
          </button>
        </div>
      </form>
    </div>
  );
}
