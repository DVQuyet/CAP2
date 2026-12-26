export default function FundHeader({
  t, importing, handleImportExcel, setShowPendingModal, pendingTransactions,
  handleExportExcel, setShowGeneralForm, setShowCampaignModal
}) {
  return (
    <header className="glass-card premium-header">
      <div className="header-info">
        <span className="header-kicker">{t("fund.title")}</span>
        <h1>{t("fund.subtitle")}</h1>
        <p>{t("fund.description")}</p>
      </div>

      <div className="header-actions">
        <label className="btn-premium btn-outline">
          <span className="material-symbols-outlined">upload_file</span>
          {importing ? t("fund.actions.processing") : t("fund.actions.importExcel")}
          <input
            type="file"
            hidden
            accept=".xlsx"
            onChange={handleImportExcel}
            disabled={importing}
          />
        </label>

        <button className="btn-premium btn-outline" onClick={() => setShowPendingModal(true)} style={{ position: 'relative' }}>
          <span className="material-symbols-outlined">rule</span>
          {t("fund.actions.approveTransactions")}
          {pendingTransactions.length > 0 && (
            <span className="badge-count">{pendingTransactions.length}</span>
          )}
        </button>

        <button className="btn-premium btn-outline" onClick={() => handleExportExcel()}>
          <span className="material-symbols-outlined">download</span>
          {t("fund.actions.yearlyReport")}
        </button>

        <button className="btn-premium btn-gold" onClick={() => setShowGeneralForm(true)}>
          <span className="material-symbols-outlined">payments</span>
          {t("fund.actions.expenseCash")}
        </button>

        <button className="btn-premium btn-green" onClick={() => setShowCampaignModal(true)}>
          <span className="material-symbols-outlined">add_circle</span>
          {t("fund.actions.newCampaign")}
        </button>
      </div>
    </header>
  );
}
