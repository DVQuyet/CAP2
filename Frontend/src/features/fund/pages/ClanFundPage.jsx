import AdminClanNotice from "../../../shared/components/AdminClanNotice";
import { isAdminWithoutClan } from "../../../shared/utils/adminClan.js";
import useClanFund from "../hooks/useClanFund.js";
import FundHeader from "../components/FundHeader";
import FundStats from "../components/FundStats";
import FundCampaigns from "../components/FundCampaigns";
import FundLedger from "../components/FundLedger";
import CreateCampaignModal from "../components/CreateCampaignModal";
import FundApprovalModal from "../components/FundApprovalModal";
import CashExpenseModal from "../components/CashExpenseModal";
import CampaignLedgerModal from "../components/CampaignLedgerModal";
import TransactionDetailModal from "../components/TransactionDetailModal";
import PendingTransactionsModal from "../components/PendingTransactionsModal";
import "./FundDesign.css";
import FundAnalytics from "../components/FundAnalytics";
import fundLayoutStyles from "../components/fundLayoutStyles.js";
import fundLedgerStyles from "../components/fundLedgerStyles.js";
import fundFormStyles from "../components/fundFormStyles.js";

const fundStyles = fundLayoutStyles + fundLedgerStyles + fundFormStyles;

export default function ClanFundPage() {
  const {
    showCampaignModal, showLedgerModal, selectedCampaign, showApprovalModal,
    showGeneralForm, selectedTransaction, showPendingModal,
    headerProps, statsProps, campaignsProps, ledgerProps, createProps,
    campaignLedgerProps, approvalProps, expenseProps, detailProps, pendingProps
  } = useClanFund();

  if (isAdminWithoutClan(campaignsProps.loadError)) return <AdminClanNotice />;

  return (
    <div className="fund-container glass-bg">
      <FundHeader {...headerProps} />

      <FundStats {...statsProps} />

      <div className="fund-analytics-compact">
        <FundAnalytics />
      </div>

      <div className="fund-main-grid">
        <FundCampaigns {...campaignsProps} />

        <FundLedger {...ledgerProps} />
      </div>

      {showCampaignModal && (
        <CreateCampaignModal {...createProps} />
      )}

      {showLedgerModal && selectedCampaign && (
        <CampaignLedgerModal {...campaignLedgerProps} />
      )}

      {showGeneralForm && (
        <CashExpenseModal {...expenseProps} />
      )}

      {/* Pending Transactions Modal */}
      {showPendingModal && (
        <PendingTransactionsModal {...pendingProps} />
      )}

      {/* Các hộp quỹ cùng bậc z: hộp mở từ hộp khác phải đứng sau trong DOM mới nằm trên. */}
      {/* Transaction Detail Modal */}
      {selectedTransaction && (
        <TransactionDetailModal {...detailProps} />
      )}

      {showApprovalModal && (
        <FundApprovalModal {...approvalProps} />
      )}

      <style
        dangerouslySetInnerHTML={{
          __html: fundStyles
        }}
      />
    </div>
  );
}
