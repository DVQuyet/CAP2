import { paymentMethods } from "../model/memberFund.js";
import FundModalClose from "./FundModalClose";

export default function MemberContributionModal({
  t, setShowGeneralForm, successMsg, generalData, setGeneralData, submitting, handleGeneralSubmit
}) {
  return (
    <div className="fund-modal-v2" onClick={() => setShowGeneralForm(false)}>
      <div className="modal-glass" style={{ maxWidth: '450px' }} onClick={e => e.stopPropagation()}>
        <div className="modal-header-v2">
          <h3>{t("fund.member.actions.voluntaryContribution")}</h3>
          <FundModalClose onClose={() => setShowGeneralForm(false)} />
        </div>
        <div className="modal-body-v2">
          {successMsg ? <div className="success-screen"><h3>{successMsg}</h3></div> : (
            <form onSubmit={handleGeneralSubmit} className="premium-form">
              <div className="method-switcher-v3" style={{ marginBottom: '1.5rem' }}>
                <label className={generalData.method === paymentMethods.cash ? 'active' : ''}>
                  <input type="radio" value={paymentMethods.cash} checked={generalData.method === paymentMethods.cash} onChange={e => setGeneralData({ ...generalData, method: e.target.value })} />
                  {t("fund.methods.cash")}
                </label>
                <label className={generalData.method === paymentMethods.transfer ? 'active' : ''}>
                  <input type="radio" value={paymentMethods.transfer} checked={generalData.method === paymentMethods.transfer} onChange={e => setGeneralData({ ...generalData, method: e.target.value })} />
                  {t("fund.methods.transfer")}
                </label>
              </div>
              <div className="form-group"><label>{t("fund.modal.form.amount")}</label><input aria-label={t("fund.modal.form.amount")} type="number" required value={generalData.amount} onChange={e => setGeneralData({ ...generalData, amount: e.target.value })} /></div>
              <div className="form-group"><label>{t("fund.modal.transactionDetail.content")}</label><textarea aria-label={t("fund.modal.transactionDetail.content")} required value={generalData.note} onChange={e => setGeneralData({ ...generalData, note: e.target.value })}></textarea></div>
              <button type="submit" className="btn-premium btn-gold" style={{ width: '100%', marginTop: '1rem' }} disabled={submitting}>{t("fund.member.actions.sendContribution")}</button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
