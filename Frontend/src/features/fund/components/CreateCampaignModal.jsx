import DateInput from "../../../shared/components/DateInput";
import { formatMoneyInput, moneyToNumber } from "../model/fundLogic.js";
import FundModalClose from "./FundModalClose";

function CampaignFields({ t, formData, setFormData }) {
  return (
    <>
      <div className="form-row-2">
        <div className="form-group">
          <label>{t("fund.modal.form.campaignName")}</label>
          <input
            type="text"
            required
            placeholder={t("fund.modal.placeholders.campaignName")}
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          />
        </div>

        <div className="form-group">
          <label>{t("fund.modal.form.year")}</label>
          <input aria-label={t("fund.modal.form.year")}
            type="number"
            required
            value={formData.year}
            onChange={(e) => setFormData({ ...formData, year: e.target.value })}
          />
        </div>
      </div>

      <div className="form-row-2">
        <div className="form-group">
          <label htmlFor="fund-target-goal">{t("fund.modal.form.targetGoal")}</label>
          <input
            id="fund-target-goal"
            inputMode="numeric"
            aria-describedby="fund-target-help"
            type="text"
            placeholder={t("fund.modal.placeholders.targetGoal")}
            value={formatMoneyInput(formData.target_goal)}
            onChange={(e) => setFormData({ ...formData, target_goal: moneyToNumber(e.target.value) })}
          />
          <small id="fund-target-help">{t("fund.modal.createCampaign.goalHelp")}</small>
        </div>

        <div className="form-group">
          <label>{t("fund.modal.form.amountPerMember")}</label>
          <input
            type="text"
            inputMode="numeric"
            placeholder={t("fund.modal.placeholders.amountPerMember")}
            value={formData.amount_per_member}
            onChange={(e) =>
              setFormData({
                ...formData,
                amount_per_member: formatMoneyInput(e.target.value)
              })
            }
          />
        </div>
      </div>

      <div className="form-row-2">
        <div className="form-group">
          <label>{t("fund.modal.form.deadline")}</label>
          <DateInput
            required
            value={formData.deadline}
            onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
          />
        </div>
      </div>
    </>
  );
}

function CampaignPaymentFields({ t, formData, setFormData, handleQRUpload, uploading }) {
  return (
    <>
      <h4 className="sub-title-v3">{t("fund.modal.form.paymentInfo")}</h4>

      <div className="form-row-2">
        <div className="form-group">
          <label>{t("fund.modal.form.bankName")}</label>
          <input
            type="text"
            placeholder={t("fund.modal.form.bankName")}
            value={formData.bank_name}
            onChange={(e) => setFormData({ ...formData, bank_name: e.target.value })}
          />
        </div>

        <div className="form-group">
          <label>{t("fund.modal.form.bankAccount")}</label>
          <input
            type="text"
            placeholder="10293..."
            value={formData.bank_account}
            onChange={(e) =>
              setFormData({ ...formData, bank_account: e.target.value })
            }
          />
        </div>
      </div>

      <div className="form-row-2">
        <div className="form-group">
          <label>{t("fund.modal.form.bankOwner")}</label>
          <input
            type="text"
            placeholder="NGUYEN VAN A"
            value={formData.bank_owner}
            onChange={(e) => setFormData({ ...formData, bank_owner: e.target.value })}
          />
        </div>

        <div className="form-group">
          <label>{t("fund.modal.form.qrCode")}</label>

          <div className="upload-box-v2">
            <input type="file" accept="image/*" hidden id="qr-upload" disabled={uploading} onChange={handleQRUpload} />

            <label htmlFor="qr-upload" className="upload-label-v3">
              <span className="material-symbols-outlined">qr_code_2</span>
              {uploading ? t("common.uploading") : formData.qr_code_media_id ? t("common.uploaded") : t("common.selectImage")}
            </label>
          </div>
        </div>
      </div>

      <div className="form-group">
        <label>{t("fund.modal.form.contributionUnit")}</label>
        <select aria-label={t("fund.modal.form.contributionUnit")}
          value={formData.contribution_unit_definition}
          onChange={(e) =>
            setFormData({
              ...formData,
              contribution_unit_definition: e.target.value
            })
          }
        >
          <option value="males_only">{t("fund.modal.form.contributionUnits.males_only")}</option>
          <option value="adults_all">{t("fund.modal.form.contributionUnits.adults_all")}</option>
          <option value="per_family">{t("fund.modal.form.contributionUnits.per_family")}</option>
        </select>
      </div>
    </>
  );
}

export default function CreateCampaignModal({
  t, formData, setFormData, handleQRUpload,
  setShowCampaignModal, handleCreateCampaign, submitting, uploading
}) {
  return (
    <div className="fund-modal-v2" onClick={() => setShowCampaignModal(false)}>
      <div className="modal-glass fund-create-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header-v2">
          <div>
            <h3>{t("fund.modal.createCampaign.title")}</h3>
            <p className="modal-subtitle">{t("fund.modal.createCampaign.subtitle")}</p>
          </div>

          <FundModalClose onClose={() => setShowCampaignModal(false)} />
        </div>

        <div className="modal-body-v2">
          <form id="fund-create-campaign" onSubmit={handleCreateCampaign} className="premium-form">
            <CampaignFields
              t={t}
              formData={formData}
              setFormData={setFormData}
            />
            <CampaignPaymentFields
              t={t}
              formData={formData}
              setFormData={setFormData}
              handleQRUpload={handleQRUpload}
              uploading={uploading}
            />
          </form>
        </div>
        <div className="modal-footer">
          <button type="button" onClick={() => setShowCampaignModal(false)} className="btn-premium btn-outline">
            {t("common.cancel")}
          </button>
          <button type="submit" form="fund-create-campaign" className="btn-premium btn-green" disabled={submitting || uploading}>
            {t("fund.actions.newCampaign")}
          </button>
        </div>
      </div>
    </div>
  );
}
