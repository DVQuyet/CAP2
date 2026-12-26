import { resolveImageUrl } from "../../../shared/utils/media";
import { formatDateVN } from "../../../shared/utils/dateFormat";
import { amountInputValue, formatCurrency, formatMoneyInput, moneyToNumber } from "../model/fundLogic.js";
import FundModalClose from "./FundModalClose";
import FundReviewButtons from "./FundReviewButtons";

function CampaignToolbar({ t, selectedCampaign, handleUpdateCampaign }) {
  return (
    <div className="mgmt-toolbar glass-card">
      <div className="mgmt-item">
        <label>{t("fund.modal.form.status")}</label>

        <select aria-label={t("fund.modal.form.status")}
          value={selectedCampaign.campaign.status}
          onChange={(e) =>
            handleUpdateCampaign(selectedCampaign.campaign.id, {
              status: e.target.value
            })
          }
        >
          <option value="open">{t("fund.modal.form.statuses.open")}</option>
          <option value="closed">{t("fund.modal.form.statuses.closed")}</option>
        </select>
      </div>

      <div className="mgmt-item">
        <label>{t("fund.modal.form.currentContributionRate")}</label>

        <div className="input-with-btn">
            <input aria-label={t("fund.modal.form.currentContributionRate")}
              type="text"
              inputMode="numeric"
              defaultValue={formatMoneyInput(amountInputValue(selectedCampaign.campaign.amount_per_member))}
              onBlur={(e) =>
                handleUpdateCampaign(selectedCampaign.campaign.id, {
                  amount_per_member: moneyToNumber(e.target.value)
                })
              }
            />
            <span>{t("fund.modal.form.amountPerMemberLabel")}</span>
        </div>
      </div>

      {selectedCampaign.campaign.qr_code_media_id && (
        <div className="mgmt-item">
          <label>{t("fund.modal.form.qrCodeLabel")}</label>

          <div className="mini-qr">
            <img
              src={resolveImageUrl({
                mediaId: selectedCampaign.campaign.qr_code_media_id
              })}
              alt={t("a11y.qrCode")}
              onClick={() =>
                window.open(
                  resolveImageUrl({
                    mediaId: selectedCampaign.campaign.qr_code_media_id
                  }),
                  "_blank"
                )
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}

function CampaignTransactions({ t, selectedCampaign, setApprovalData, setShowApprovalModal }) {
  return (
    <div className="ledger-table-wrapper">
      <table className="fund-table-v3 ui-table-cards">
        <thead>
          <tr>
            <th>{t("fund.modal.form.payer")}</th>
            <th>{t("fund.modal.form.date")}</th>
            <th>{t("fund.modal.form.amount")}</th>
            <th>{t("fund.modal.form.action")}</th>
          </tr>
        </thead>

        <tbody>
          {selectedCampaign.transactions.map((tx) => (
            <tr key={`${tx.type}-${tx.id}`}>
              <td data-label={t("fund.modal.form.payer")}>
                <strong>{tx.person_name || '---'}</strong>
                <div style={{ fontSize: '0.75rem', color: '#666' }}>{tx.note}</div>
              </td>

              <td data-label={t("fund.modal.form.date")}>{formatDateVN(tx.contribution_date || tx.created_at)}</td>

              <td className="tx-val income" data-label={t("fund.modal.form.amount")}>
                +{formatCurrency(tx.amount)}
              </td>

              <td data-label={t("fund.modal.form.action")}>
                {tx.status === "pending" ? (
                  <FundReviewButtons
                    t={t}
                    tx={tx}
                    approveLabel={t("fund.modal.form.approveNow")}
                    setApprovalData={setApprovalData}
                    setShowApprovalModal={setShowApprovalModal}
                  />
                ) : (
                  <span className="done-pill">{t(tx.status === "rejected" ? "fund.modal.form.rejected" : "fund.modal.form.completed")}</span>
                )}
              </td>
            </tr>
          ))}

          {!selectedCampaign.transactions.length && (
            <tr>
              <td colSpan="4" className="table-empty">
                {t("fund.ledger.noTransactionInCampaign")}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export default function CampaignLedgerModal({
  t, selectedCampaign, handleUpdateCampaign, handleExportExcel,
  setShowLedgerModal, setApprovalData, setShowApprovalModal
}) {
  return (
    <div className="fund-modal-v2" onClick={() => setShowLedgerModal(false)}>
      <div className="modal-glass ledger-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header-v2">
          <div>
            <h3>{t("fund.actions.manage")}: {selectedCampaign.campaign.name}</h3>
            <p className="modal-subtitle">{t("fund.modal.ledger.subtitle")}</p>
          </div>

          <div className="header-actions-v2">
            <button
              className="btn-export-v2"
              onClick={() => handleExportExcel(selectedCampaign.campaign.id)}
            >
              {t("fund.actions.exportExcel")}
            </button>

            <FundModalClose onClose={() => setShowLedgerModal(false)} />
          </div>
        </div>

        <div className="modal-body-v2">
          <CampaignToolbar
            t={t}
            selectedCampaign={selectedCampaign}
            handleUpdateCampaign={handleUpdateCampaign}
          />

          <div className="ledger-stats-v3">
            <div className="l-stat">
              <span>{t("fund.modal.form.collected")}</span>
              <strong>{selectedCampaign.stats.paid_count}</strong>
            </div>

            <div className="l-stat">
              <span>{t("fund.modal.form.collectedTotal")}</span>
              <strong>{formatCurrency(selectedCampaign.stats.collected_amount)}</strong>
            </div>

            <div className="l-stat">
              <span>{t("fund.modal.form.completionRate")}</span>
              <strong>{selectedCampaign.stats.completion_rate.toFixed(1)}%</strong>
            </div>
          </div>

          <CampaignTransactions
            t={t}
            selectedCampaign={selectedCampaign}
            setApprovalData={setApprovalData}
            setShowApprovalModal={setShowApprovalModal}
          />
        </div>
      </div>
    </div>
  );
}
