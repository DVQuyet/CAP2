import MemberAccountDialog from "../components/MemberAccountDialog";
import { AccountHeader, AccountSummary } from "../components/account/AccountHeader";
import AccountList from "../components/account/AccountList";
import AccountRelations from "../components/account/AccountRelations";
import useAccounts from "../hooks/useAccounts";
import useAccountRelations from "../hooks/useAccountRelations";
import { useLanguage } from "../../../i18n/LanguageContext";
import "./manager.css";
import "../../../styles/table-cards.css";
import "../../../styles/account-controls.css";

export default function AccountPage() {
  const { t } = useLanguage();
  const {
    members, loading, loadMembers, saving, message, error, setError, isAdmin, canAssignManager,
    createForm, createOpen, setCreateOpen, updateCreateField, submitCreate,
    editAccountId, setEditAccountId, editForm, updateEditField, openEdit, saveEdit,
    summary, filters, filteredMembers,
  } = useAccounts(t);
  const relations = useAccountRelations(members, t, setError);

  return (
    <section className="manager-data-page member-manager-pro">
      <AccountHeader
        t={t}
        loadMembers={loadMembers}
        loading={loading}
        setRelationOpen={relations.setRelationOpen}
        setCreateOpen={setCreateOpen}
      />

      {message && <div className="manager-inline-message">{message}</div>}
      {error && <div className="manager-inline-error">{error}</div>}

      <AccountSummary t={t} summary={summary} />

      {relations.relationOpen && <AccountRelations t={t} relations={relations} />}

      {createOpen && (
        <MemberAccountDialog
          form={createForm}
          onChange={updateCreateField}
          onSubmit={submitCreate}
          onClose={() => setCreateOpen(false)}
          saving={saving}
          isAdmin={isAdmin}
        />
      )}

      <AccountList
        t={t}
        members={members}
        filteredMembers={filteredMembers}
        filters={filters}
        loading={loading}
        setRelationOpen={relations.setRelationOpen}
        editFor={(member) => isAdmin || Number(member.role_id) === 3 ? openEdit : null}
      />

      {editAccountId && (
        <MemberAccountDialog
          accountId={editAccountId}
          form={editForm}
          onChange={updateEditField}
          onSubmit={saveEdit}
          onClose={() => setEditAccountId(null)}
          saving={saving}
          canAssignManager={canAssignManager}
        />
      )}
    </section>
  );
}
