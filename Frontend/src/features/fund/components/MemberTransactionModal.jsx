import { formatDateVN } from "../../../shared/utils/dateFormat";
import { formatMemberCurrency, getMethodLabel } from "../model/memberFund.js";
import FundModalClose from "./FundModalClose";

export default function MemberTransactionModal({ t, selectedTransaction, setSelectedTransaction }) {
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
                {formatMemberCurrency(selectedTransaction.amount)}
              </strong>
            </div>
            <div className="detail-row">
              <label>{t("fund.modal.transactionDetail.date")}:</label>
              <span>{formatDateVN(selectedTransaction.date)}</span>
            </div>
            <div className="detail-row">
              <label>{t("fund.modal.transactionDetail.method")}:</label>
              <span>{getMethodLabel(selectedTransaction.method, t)}</span>
            </div>
            <div className="detail-row">
              <label>{t("fund.modal.transactionDetail.content")}:</label>
              <span>{selectedTransaction.note}</span>
            </div>
            {selectedTransaction.person_name && (
              <div className="detail-row">
                <label>{selectedTransaction.type === 'income' ? `${t("fund.modal.transactionDetail.payer")}:` : `${t("fund.modal.transactionDetail.recipient")}:`}</label>
                <span>{selectedTransaction.person_name}</span>
              </div>
            )}
            {selectedTransaction.manager_note && (
              <div className="detail-row" style={{ marginTop: '1rem', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '1rem' }}>
                <label>{t("fund.modal.transactionDetail.managerNote")}:</label>
                <p style={{ fontStyle: 'italic', color: 'rgba(255,255,255,0.7)' }}>{selectedTransaction.manager_note}</p>
              </div>
            )}
            {selectedTransaction.recipient_note && (
              <div className="detail-row" style={{ marginTop: '1rem', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '1rem' }}>
                <label>{t("fund.modal.transactionDetail.recipientNote")}:</label>
                <p style={{ fontStyle: 'italic', color: 'rgba(255,255,255,0.7)' }}>{selectedTransaction.recipient_note}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
