import { resolveImageUrl } from "../../../shared/utils/media";
import { formatDateVN } from "../../../shared/utils/dateFormat";
import { formatCurrency } from "../model/fundLogic.js";
import { approvalForTransaction, canReviewTransaction } from "../model/clanFund.js";
import FundModalClose from "./FundModalClose";

function TransactionNotes({ t, selectedTransaction }) {
  return (
    <>
      {selectedTransaction.manager_note && (
        <div className="detail-row" style={{ marginTop: '1rem', borderTop: '1px solid rgba(0,0,0,0.1)', paddingTop: '1rem' }}>
          <label>{t("fund.modal.transactionDetail.managerNote")}:</label>
          <p style={{ fontStyle: 'italic', color: 'rgba(0,0,0,0.7)' }}>{selectedTransaction.manager_note}</p>
        </div>
      )}
      {selectedTransaction.recipient_note && (
        <div className="detail-row" style={{ marginTop: '1rem', borderTop: '1px solid rgba(0,0,0,0.1)', paddingTop: '1rem' }}>
          <label>{t("fund.modal.transactionDetail.recipientNote")}:</label>
          <p style={{ fontStyle: 'italic', color: 'rgba(0,0,0,0.7)' }}>{selectedTransaction.recipient_note}</p>
        </div>
      )}
      {selectedTransaction.evidence_media_id && (
        <div className="detail-row" style={{ flexDirection: 'column', alignItems: 'flex-start', marginTop: '1rem' }}>
          <label>{t("fund.modal.transactionDetail.bill")}:</label>
          <img
            src={resolveImageUrl({ mediaId: selectedTransaction.evidence_media_id })}
            alt={t("a11y.bill")}
            style={{ width: '100%', borderRadius: '12px', marginTop: '8px', border: '1px solid #ddd' }}
            onClick={() => window.open(resolveImageUrl({ mediaId: selectedTransaction.evidence_media_id }), '_blank')}
          />
        </div>
      )}
    </>
  );
}

function TransactionActions({ t, selectedTransaction, setSelectedTransaction, setApprovalData, setShowApprovalModal }) {
  return (
    <div className="detail-actions" style={{ marginTop: '1.5rem', display: 'flex', gap: '10px' }}>
      <button
        className="btn-premium btn-green"
        style={{ flex: 1 }}
        onClick={() => {
          setApprovalData(approvalForTransaction(selectedTransaction, 'approved'));
          setSelectedTransaction(null);
          setShowApprovalModal(true);
        }}
      >
        {t("fund.modal.transactionDetail.approve")}
      </button>
      <button
        className="btn-premium btn-outline"
        style={{ flex: 1, color: '#e74c3c' }}
        onClick={() => {
          setApprovalData(approvalForTransaction(selectedTransaction, 'rejected'));
          setSelectedTransaction(null);
          setShowApprovalModal(true);
        }}
      >
        {t("fund.modal.transactionDetail.reject")}
      </button>
    </div>
  );
}

export default function TransactionDetailModal({
  t, selectedTransaction, setSelectedTransaction, translateMethod,
  translateCategory, setApprovalData, setShowApprovalModal
}) {
  return (
    <div className="fund-modal-v2" onClick={() => setSelectedTransaction(null)}>
      <div className="modal-glass" style={{ maxWidth: '450px' }} onClick={e => e.stopPropagation()}>
        <div className="modal-header-v2">
          <h3>{t("fund.modal.transactionDetail.title")}</h3>
          <FundModalClose onClose={() => setSelectedTransaction(null)} />
        </div>
        <div className="modal-body-v2">
          <div className="tx-detail-v3">
            <div className="detail-row">
              <label>{t("fund.modal.transactionDetail.type")}:</label>
              <span className={`pill ${selectedTransaction.type}`}>{selectedTransaction.type === 'income' ? t("fund.modal.transactionDetail.income") : t("fund.modal.transactionDetail.expense")}</span>
            </div>
            <div className="detail-row">
              <label>{t("fund.modal.transactionDetail.amount")}:</label>
              <strong style={{ color: selectedTransaction.type === 'income' ? '#2ecc71' : '#ff7675' }}>
                {formatCurrency(selectedTransaction.amount)}
              </strong>
            </div>
            <div className="detail-row">
              <label>{t("fund.modal.transactionDetail.date")}:</label>
              <span>{formatDateVN(selectedTransaction.date)}</span>
            </div>
            <div className="detail-row">
              <label>{t("fund.modal.transactionDetail.method")}:</label>
              <span>{translateMethod(selectedTransaction.method)}</span>
            </div>
            <div className="detail-row">
              <label>{t("fund.modal.transactionDetail.content")}:</label>
              <span>{selectedTransaction.note}</span>
            </div>
            <div className="detail-row">
              <label>{t("fund.modal.transactionDetail.category")}:</label>
              <span>{translateCategory(selectedTransaction.category || "Khác")}</span>
            </div>
            {selectedTransaction.person_name && (
              <div className="detail-row">
                <label>{selectedTransaction.type === 'income' ? t("fund.modal.transactionDetail.payer") : t("fund.modal.transactionDetail.recipient")}:</label>
                <span>{selectedTransaction.person_name}</span>
              </div>
            )}
            <TransactionNotes t={t} selectedTransaction={selectedTransaction} />
            {canReviewTransaction(selectedTransaction) && (
              <TransactionActions
                t={t}
                selectedTransaction={selectedTransaction}
                setSelectedTransaction={setSelectedTransaction}
                setApprovalData={setApprovalData}
                setShowApprovalModal={setShowApprovalModal}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
