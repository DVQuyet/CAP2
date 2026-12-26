import { resolveImageUrl } from "../../../shared/utils/media";
import { formatMemberCurrency, paymentMethods } from "../model/memberFund.js";
import FundModalClose from "./FundModalClose";

function PayInstructions({ t, formData, selectedCampaign }) {
  return formData.method === paymentMethods.transfer ? (
    <div className="bank-details-v3">
      <div className="bank-card-v3">
        <div className="bank-row"><label>{t("fund.member.bank.bankName")}:</label> <span>{selectedCampaign.campaign.bank_name}</span></div>
        <div className="bank-row"><label>{t("fund.member.bank.bankAccount")}:</label> <strong>{selectedCampaign.campaign.bank_account}</strong></div>
        <div className="bank-row"><label>{t("fund.member.bank.bankOwner")}:</label> <span>{selectedCampaign.campaign.bank_owner}</span></div>
        <div className="bank-row total-row">
          <label>{t("fund.modal.form.amount")}:</label> <strong>{formatMemberCurrency(selectedCampaign.campaign.amount_per_member)}</strong>
        </div>
      </div>
      {selectedCampaign.campaign.qr_code_media_id && (
        <div className="qr-box-v3">
          <img src={resolveImageUrl({ mediaId: selectedCampaign.campaign.qr_code_media_id })} alt={t("a11y.qrCode")} />
          <p>{t("fund.member.bank.qrHelp")}</p>
        </div>
      )}
    </div>
  ) : (
    <div className="cash-info-v3">
      <div className="cash-card-v3">
        <span className="material-symbols-outlined large-icon">info</span>
        <h4>{t("fund.member.cash.title")}</h4>
        <p>{t("fund.member.cash.desc1")}</p>
        <p>{t("fund.member.cash.desc2")}</p>
      </div>
    </div>
  );
}

function PayForm({ t, formData, setFormData, submitting, uploading, handleUploadBill, handleSubmit }) {
  const missingBill = formData.method === paymentMethods.transfer && !formData.evidence_media_id;
  return (
    <form onSubmit={handleSubmit} className="premium-form">
      <h4 style={{ marginBottom: '0.75rem' }}>{t("fund.member.form.reportTitle")}</h4>
      <div className="form-group"><label>{t("fund.member.form.contributionAmount")}</label><input aria-label={t("fund.member.form.contributionAmount")} type="number" required value={formData.amount} onChange={e => setFormData({ ...formData, amount: e.target.value })} /></div>

      {formData.method === paymentMethods.transfer && (
        <div className="form-group">
          <label>{t("fund.member.form.billImage")}</label>
          <div className="upload-box-v2">
            <input type="file" accept="image/*" onChange={handleUploadBill} id="bill-upload" disabled={uploading} hidden />
            <label htmlFor="bill-upload" className="upload-label-v3">
              <span className="material-symbols-outlined">image</span>
              {uploading ? t("common.uploading") : formData.evidence_media_id ? t("fund.member.form.billAttached") : t("fund.member.form.uploadBill")}
            </label>
          </div>
        </div>
      )}

      <div className="form-group"><label>{t("fund.member.form.note")}</label><textarea aria-label={t("fund.member.form.note")} value={formData.note} onChange={e => setFormData({ ...formData, note: e.target.value })} placeholder={t("fund.member.form.notePlaceholder")}></textarea></div>

      <button type="submit" className="btn-premium btn-green" style={{ width: '100%', marginTop: '1rem' }} aria-describedby={missingBill ? "bill-required" : undefined} disabled={submitting || uploading || missingBill}>
        {t("fund.member.actions.sendReport")}
      </button>
      {missingBill && <small id="bill-required" style={{ display: 'block', marginTop: '0.5rem', textAlign: 'center' }}>{t("fund.member.form.billRequired")}</small>}
    </form>
  );
}

export default function MemberPayModal({
  t, onClose, selectedCampaign, successMsg, formData, setFormData,
  submitting, uploading, handleUploadBill, handleSubmit
}) {
  return (
    <div className="fund-modal-v2" onClick={onClose}>
      <div className="modal-glass" style={{ maxWidth: '850px' }} onClick={e => e.stopPropagation()}>
        <div className="modal-header-v2">
          <h3>{t("fund.member.modal.payTitle")}</h3>
          <FundModalClose onClose={onClose} />
        </div>
        <div className="modal-body-v2">
          {successMsg ? (
            <div className="success-screen">
              <span className="material-symbols-outlined">check_circle</span>
              <h3>{t("fund.member.messages.thankYou")}</h3>
              <p>{successMsg}</p>
            </div>
          ) : (
            <div className="pay-container-v3">
              {/* Method Switcher */}
              <div className="method-switcher-v3">
                <label className={formData.method === paymentMethods.transfer ? 'active' : ''}>
                  <input type="radio" value={paymentMethods.transfer} checked={formData.method === paymentMethods.transfer} onChange={e => setFormData({ ...formData, method: e.target.value })} />
                  <span className="material-symbols-outlined">account_balance</span> {t("fund.methods.transfer")}
                </label>
                <label className={formData.method === paymentMethods.cash ? 'active' : ''}>
                  <input type="radio" value={paymentMethods.cash} checked={formData.method === paymentMethods.cash} onChange={e => setFormData({ ...formData, method: e.target.value })} />
                  <span className="material-symbols-outlined">payments</span> {t("fund.methods.cash")}
                </label>
              </div>

              <div className="pay-layout-v3">
                <PayInstructions t={t} formData={formData} selectedCampaign={selectedCampaign} />

                <PayForm
                  t={t} formData={formData} setFormData={setFormData} submitting={submitting} uploading={uploading}
                  handleUploadBill={handleUploadBill} handleSubmit={handleSubmit}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
