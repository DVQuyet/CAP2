import "./FundDesign.css";
import AdminClanNotice from "../../../shared/components/AdminClanNotice";
import { isAdminWithoutClan } from "../../../shared/utils/adminClan.js";
import { MemberCampaigns, MemberLedger } from "../components/MemberFundSections";
import MemberPayModal from "../components/MemberPayModal";
import MemberContributionModal from "../components/MemberContributionModal";
import MemberTransactionModal from "../components/MemberTransactionModal";
import useMemberFund from "../hooks/useMemberFund.js";

export default function MemberFundPage() {
  const {
    t, campaigns, loading, loadError, loadData, mainLedgerTransactions,
    selectedTransaction, setSelectedTransaction,
    selectedCampaign, openPayModal, closePayModal, formData, setFormData,
    uploading, submitting, successMsg, handleUploadBill, handleSubmit,
    showGeneralForm, setShowGeneralForm, generalData, setGeneralData,
    generalSubmitting, generalSuccess, handleGeneralSubmit
  } = useMemberFund();

  if (isAdminWithoutClan(loadError)) return <AdminClanNotice />;

  return (
    <div className="fund-container glass-bg">
      {/* Hero Header */}
      <header className="glass-card mb-4" style={{ textAlign: 'center', padding: '1.5rem 1rem', background: 'rgba(17, 20, 32, 0.6)' }}>
        <h1 style={{ color: '#fff', fontSize: '2.5rem', marginBottom: '0.5rem' }}>{t("fund.member.hero.title")}</h1>
        <p style={{ fontSize: '1.1rem', color: 'rgba(255,255,255,0.6)', maxWidth: '600px', margin: '0 auto 1.5rem' }}>
          {t("fund.member.hero.subtitle")}
        </p>
        <button className="btn-premium btn-gold" onClick={() => setShowGeneralForm(true)}>
          <span className="material-symbols-outlined">volunteer_activism</span> {t("fund.member.actions.voluntaryContribution")}
        </button>
      </header>

      <div className="member-fund-grid">
        <MemberCampaigns t={t} campaigns={campaigns} loading={loading} loadError={loadError} loadData={loadData} openPayModal={openPayModal} />

        <MemberLedger t={t} mainLedgerTransactions={mainLedgerTransactions} setSelectedTransaction={setSelectedTransaction} />
      </div>

      {/* Payment Modal */}
      {selectedCampaign && (
        <MemberPayModal
          t={t} onClose={closePayModal} selectedCampaign={selectedCampaign} successMsg={successMsg}
          formData={formData} setFormData={setFormData} submitting={submitting} uploading={uploading}
          handleUploadBill={handleUploadBill} handleSubmit={handleSubmit}
        />
      )}

      {/* General Modal */}
      {showGeneralForm && (
        <MemberContributionModal
          t={t} setShowGeneralForm={setShowGeneralForm} successMsg={generalSuccess}
          generalData={generalData} setGeneralData={setGeneralData} submitting={generalSubmitting}
          handleGeneralSubmit={handleGeneralSubmit}
        />
      )}

      {/* Transaction Detail Modal */}
      {selectedTransaction && (
        <MemberTransactionModal
          t={t} selectedTransaction={selectedTransaction} setSelectedTransaction={setSelectedTransaction}
        />
      )}
    </div>
  );
}
