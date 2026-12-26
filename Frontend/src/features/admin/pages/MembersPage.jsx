import { Link } from "react-router-dom";
import "./MembersPage.css";
import ErrorState from "../../../shared/components/ErrorState";
import useMembersPage from "../hooks/useMembersPage.js";
import { getSelectedClanName } from "../model/memberAccounts.js";
import { AccountFilters, AccountsTable, DeleteAccountModal } from "../components/MemberAccounts.jsx";
import { renderClanFolders, renderAccountRows, renderAccountForm } from "../components/memberViews.jsx";

export default function MembersPage() {
  const {
    t, loading, error, fetchData, selectedClan, clanCards, showModal, confirmDelete,
    folders, filters, table, rows, modal, deletion,
  } = useMembersPage();

  if (loading) return <div className="loading-state">{t("admin.accounts.messages.loading")}</div>;

  const selectedClanName = getSelectedClanName(clanCards, selectedClan, t);

  return (
    <section className="account-management-page">
      <header className="page-header page-heading-on-dark">
        <div className="breadcrumb-nav">
          <Link to="/dashboard">{t("layout.adminMenu.overview")}</Link>
          <span className="separator">/</span>
          <span className="active">{t("layout.adminMenu.accounts")}</span>
        </div>
        <h1>{t("layout.adminMenu.accounts")}</h1>
      </header>

      {selectedClan === null ? (
        renderClanFolders(folders)
      ) : (
        <AccountFilters {...filters} selectedClanName={selectedClanName} />
      )}

      {error && <ErrorState message={error} onRetry={fetchData} />}

      {selectedClan !== null && (
        <AccountsTable {...table}>
          {renderAccountRows(rows)}
        </AccountsTable>
      )}

      {showModal && renderAccountForm(modal)}
      {/* 🌟 Premium Confirm Modal */}
      {confirmDelete.show && <DeleteAccountModal {...deletion} />}
    </section>
  );
}
