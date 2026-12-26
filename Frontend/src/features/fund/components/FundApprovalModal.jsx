import { resolveImageUrl } from "../../../shared/utils/media";
import { formatCurrency } from "../model/fundLogic.js";
import FundModalClose from "./FundModalClose";

export default function FundApprovalModal({ t, setShowApprovalModal, approvalData, setApprovalData, handleApprove, submitting }) {
  const rejecting = approvalData.status === "rejected";
  return (
    <div className="fund-modal-v2" onClick={() => setShowApprovalModal(false)}>
      <div className="modal-glass approval-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header-v2">
          <div>
            <h3>{t(rejecting ? "fund.modal.approval.rejectTitle" : "fund.modal.approval.title")}</h3>
            <p className="modal-subtitle">{t("fund.modal.approval.subtitle")}</p>
          </div>

          <FundModalClose onClose={() => setShowApprovalModal(false)} />
        </div>

        <div className="modal-body-v2">
          <div className="approval-info glass-card">
            <div className="info-row">
              <span>{t("fund.modal.approval.member")}:</span>
              <strong>{approvalData.person_name}</strong>
            </div>

            <div className="info-row">
              <span>{t("fund.modal.approval.amount")}:</span>
              <strong style={{ color: "#2ecc71" }}>
                {formatCurrency(approvalData.amount)}
              </strong>
            </div>
          </div>

          {approvalData.evidence_media_id && (
            <div className="evidence-view">
              <label>{t("fund.modal.approval.bill")}</label>
              <img
                src={resolveImageUrl({
                  mediaId: approvalData.evidence_media_id
                })}
                alt={t("a11y.evidence")}
                className="bill-img-v3"
              />
            </div>
          )}

          <form onSubmit={handleApprove} className="premium-form">
            <div className="form-group">
              <label>{t("fund.modal.approval.note")}</label>
              <textarea aria-label={t("fund.modal.approval.note")}
                value={approvalData.manager_note}
                onChange={(e) =>
                  setApprovalData({
                    ...approvalData,
                    manager_note: e.target.value
                  })
                }
                rows="2"
                placeholder={t("fund.modal.approval.notePlaceholder")}
              ></textarea>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                onClick={() => setShowApprovalModal(false)}
                className="btn-premium btn-outline"
              >
                {t("fund.modal.approval.waitLater")}
              </button>

              <button type="submit" className="btn-premium btn-green" disabled={submitting}>
                {t(rejecting ? "fund.modal.approval.confirmReject" : "fund.modal.approval.confirm")}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
