import { ACCOUNTS_PER_PAGE, getPagination } from "../model/memberAccounts.js";

export const Pagination = ({ currentPage, totalItems, itemsPerPage, onPageChange, t }) => {
  const pagination = getPagination(currentPage, totalItems, itemsPerPage);
  if (!pagination) return null;
  const { totalPages, pages } = pagination;

  return (
    <div className="admin-pagination">
      <button aria-label={t("a11y.firstPage")}
        type="button"
        className="pagination-btn"
        disabled={currentPage === 1}
        onClick={() => onPageChange(1)}
      >
        <span className="material-symbols-outlined">first_page</span>
      </button>

      {totalPages > 5 && (
        <button aria-label={t("a11y.previousPage")}
          type="button"
          className="pagination-btn"
          disabled={currentPage === 1}
          onClick={() => onPageChange(currentPage - 1)}
        >
          <span className="material-symbols-outlined">chevron_left</span>
        </button>
      )}

      {pages.map(p => (
        <button
          type="button"
          key={p}
          className={`pagination-number ${p === currentPage ? "active" : ""}`}
          onClick={() => onPageChange(p)}
        >
          {p}
        </button>
      ))}

      {totalPages > 5 && (
        <button aria-label={t("a11y.nextPage")}
          type="button"
          className="pagination-btn"
          disabled={currentPage === totalPages}
          onClick={() => onPageChange(currentPage + 1)}
        >
          <span className="material-symbols-outlined">chevron_right</span>
        </button>
      )}

      <button aria-label={t("a11y.lastPage")}
        type="button"
        className="pagination-btn"
        disabled={currentPage === totalPages}
        onClick={() => onPageChange(totalPages)}
      >
        <span className="material-symbols-outlined">last_page</span>
      </button>
    </div>
  );
};

export function AccountFilters({
  backToClanFolders, selectedClanName, searchTerm, setSearchTerm, openAdd, t,
}) {
  return (
    <>
      <div className="premium-toolbar">
        <div className="page-heading-on-dark" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <button type="button" className="action-btn-circle" onClick={backToClanFolders} title={t("admin.accounts.actions.back")} aria-label={t("admin.accounts.actions.back")}>
                <span className="material-symbols-outlined">arrow_back</span>
            </button>
            <h2 style={{ margin: 0, fontSize: '1.4rem' }}>{selectedClanName}</h2>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
            <div className="search-box-premium">
                <span className="material-symbols-outlined">search</span>
                <input
                    type="text"
                    placeholder={t("admin.accounts.detail.searchPlaceholder")}
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                />
            </div>
            <button className="admin-primary-btn" onClick={openAdd} style={{ padding: '0 20px', borderRadius: '12px' }}>
                <span className="material-symbols-outlined">person_add</span>
                {t("admin.accounts.actions.add")}
            </button>
        </div>
      </div>
    </>
  );
}

export function AccountsTable({
  currentAccountPage, filteredAccounts, setCurrentAccountPage, t, children,
}) {
  return (
    <div className="premium-dark-glass">
      <table className="premium-table ui-table-cards">
        <thead>
          <tr>
            <th>{t("admin.accounts.table.cols.account")}</th>
            <th>{t("admin.accounts.table.cols.role")}</th>
            <th>{t("admin.accounts.table.cols.status")}</th>
            <th>{t("admin.accounts.table.cols.createdAt")}</th>
            <th className="text-right">{t("admin.accounts.table.cols.actions")}</th>
          </tr>
        </thead>
        <tbody>
          {children}
        </tbody>
      </table>

      <Pagination
        currentPage={currentAccountPage}
        totalItems={filteredAccounts.length}
        itemsPerPage={ACCOUNTS_PER_PAGE}
        onPageChange={setCurrentAccountPage}
        t={t}
      />
      {filteredAccounts.length === 0 && (
        <div className="empty-container">
          <span className="material-symbols-outlined">manage_accounts</span>
          <p>{t("admin.accounts.table.empty")}</p>
        </div>
      )}
    </div>
  );
}

export function DeleteAccountModal({ confirmDelete, setConfirmDelete, confirmDeleteAccount, t }) {
  return (
    <div className="premium-modal-overlay" onMouseDown={() => setConfirmDelete({ show: false, account: null })}>
        <div className="premium-confirm-card" onMouseDown={(e) => e.stopPropagation()}>
            <div className="warning-icon-wrapper">
                <span className="material-symbols-outlined">warning</span>
            </div>
            <h3 style={{ color: '#4a160f', fontSize: '1.4rem', margin: '0 0 10px' }}>{t("admin.accounts.modal.deleteTitle")}</h3>
            <p style={{ color: '#7d5b43', lineHeight: 1.5 }}>
                {t("admin.accounts.messages.deleteConfirm", { email: confirmDelete.account?.email })}
            </p>
            <div className="confirm-actions">
                <button className="btn-premium-cancel" onClick={() => setConfirmDelete({ show: false, account: null })}>
                    {t("common.cancel")}
                </button>
                <button className="btn-premium-confirm" onClick={confirmDeleteAccount}>
                    {t("common.delete")}
                </button>
            </div>
        </div>
    </div>
  );
}
