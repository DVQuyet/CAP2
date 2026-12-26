export function AccountHeader({ t, loadMembers, loading, setRelationOpen, setCreateOpen }) {
  return (
    <div className="member-pro-header">
      <div>
        <span>{t("manager.accounts.hero.kicker")}</span>
        <h2>{t("manager.accounts.hero.title")}</h2>
        <p>{t("manager.accounts.hero.description")}</p>
      </div>

      <div className="member-pro-header-actions">
        <button
          className="member-pro-btn member-pro-btn-light"
          type="button"
          onClick={loadMembers}
          disabled={loading}
        >
          <span className="material-symbols-outlined">refresh</span>
          {loading ? t("manager.accounts.actions.refreshing") : t("manager.accounts.actions.refresh")}
        </button>

        <button
          className="member-pro-btn member-pro-btn-gold"
          type="button"
          onClick={() => {
            setRelationOpen(false);
            setCreateOpen(true);
          }}
        >
          <span className="material-symbols-outlined">person_add</span>
          {t("manager.accounts.actions.addMember")}
        </button>
      </div>
    </div>
  );
}

export function AccountSummary({ t, summary }) {
  return (
    <div className="member-pro-summary">
      <div className="member-pro-stat">
        <span className="material-symbols-outlined">groups</span>
        <div>
          <strong>{summary.total}</strong>
          <p>{t("manager.accounts.summary.total")}</p>
        </div>
      </div>

      <div className="member-pro-stat">
        <span className="material-symbols-outlined">male</span>
        <div>
          <strong>{summary.male}</strong>
          <p>{t("manager.accounts.summary.male")}</p>
        </div>
      </div>

      <div className="member-pro-stat">
        <span className="material-symbols-outlined">female</span>
        <div>
          <strong>{summary.female}</strong>
          <p>{t("manager.accounts.summary.female")}</p>
        </div>
      </div>

      <div className="member-pro-stat">
        <span className="material-symbols-outlined">favorite</span>
        <div>
          <strong>{summary.living}</strong>
          <p>{t("manager.accounts.summary.living")}</p>
        </div>
      </div>

      <div className="member-pro-stat">
        <span className="material-symbols-outlined">pending_actions</span>
        <div>
          <strong>{summary.pending}</strong>
          <p>{t("manager.accounts.summary.pending")}</p>
        </div>
      </div>
    </div>
  );
}
