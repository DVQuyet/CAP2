import { rowLikeProps } from "../../../shared/utils/a11yClick";
import { formatDateVN } from "../../../shared/utils/dateFormat";
import { formatCurrency } from "../model/fundLogic.js";
import { canReviewTransaction } from "../model/clanFund.js";
import FundModalClose from "./FundModalClose";
import FundReviewButtons from "./FundReviewButtons";

export default function PendingTransactionsModal({
  t, pendingTransactions, setShowPendingModal, setSelectedTransaction, setApprovalData, setShowApprovalModal
}) {
  return (
    <div className="fund-modal-v2" onClick={() => setShowPendingModal(false)}>
      <div className="modal-glass ledger-modal" style={{ maxWidth: '800px' }} onClick={e => e.stopPropagation()}>
        <div className="modal-header-v2">
          <div>
            <h3>{t("fund.modal.pending.title")}</h3>
            <p className="modal-subtitle">{t("fund.modal.pending.subtitle", { count: pendingTransactions.length })}</p>
          </div>
          <FundModalClose onClose={() => setShowPendingModal(false)} />
        </div>
        <div className="modal-body-v2">
          <div className="ledger-table-wrapper" style={{ maxHeight: '60vh' }}>
            <table className="fund-table-v3 ui-table-cards">
              <thead>
                <tr>
                  <th>{t("fund.ledger.transaction")}</th>
                  <th>{t("fund.modal.transactionDetail.payer")}/{t("fund.modal.transactionDetail.recipient")}</th>
                  <th>{t("fund.ledger.amount")}</th>
                  <th>{t("fund.modal.form.action")}</th>
                </tr>
              </thead>
              <tbody>
                {pendingTransactions.map(tx => (
                  <tr {...rowLikeProps} key={`${tx.type}-${tx.id}`} onClick={() => setSelectedTransaction(tx)} style={{ cursor: 'pointer' }}>
                    <td data-label={t("fund.ledger.transaction")}>
                      <div className="tx-name">{tx.note || (tx.type === 'income' ? t("fund.modal.pending.income") : t("fund.modal.pending.expense"))}</div>
                      <div className="tx-date">{formatDateVN(tx.date)}</div>
                    </td>
                    <td data-label={`${t("fund.modal.transactionDetail.payer")}/${t("fund.modal.transactionDetail.recipient")}`}>{tx.person_name || '---'}</td>
                    <td className={`tx-val ${tx.type}`} data-label={t("fund.ledger.amount")}>
                      {tx.type === 'income' ? '+' : '-'}{formatCurrency(tx.amount)}
                    </td>
                    <td data-label={t("fund.modal.form.action")}>
                      {canReviewTransaction(tx) ? (
                        <FundReviewButtons
                          t={t}
                          tx={tx}
                          approveLabel={t("fund.modal.pending.approve")}
                          setApprovalData={setApprovalData}
                          setShowApprovalModal={setShowApprovalModal}
                        />
                      ) : t("fund.modal.pending.expenseNotReviewable")}
                    </td>
                  </tr>
                ))}
                {!pendingTransactions.length && (
                  <tr><td colSpan="4" className="table-empty">{t("fund.modal.pending.noPending")}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-premium btn-outline" onClick={() => setShowPendingModal(false)}>
            {t("common.close")}
          </button>
        </div>
      </div>
    </div>
  );
}
