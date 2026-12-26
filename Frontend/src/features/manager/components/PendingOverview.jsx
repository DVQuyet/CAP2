export function PendingHero({ t, loadPending, loading }) {
  return (
    <section className="pending-pro-hero">
      <div className="pending-pro-hero-left">
        <div className="pending-pro-hero-icon">
          <span className="material-symbols-outlined">fact_check</span>
        </div>

        <div>
          <span className="pending-pro-kicker">{t("manager.pending.hero.kicker")}</span>
          <h2>{t("manager.pending.hero.title")}</h2>
          <p>{t("manager.pending.hero.description")}</p>
        </div>
      </div>

      <div className="pending-pro-hero-actions">
        <button
          className="pending-pro-btn pending-pro-btn-light"
          type="button"
          onClick={loadPending}
          disabled={loading}
        >
          <span className="material-symbols-outlined">refresh</span>
          {loading ? t("common.loading") : t("common.reload")}
        </button>
      </div>
    </section>
  );
}

export function PendingSummary({ summaryCards, loading }) {
  return (
    <section className="pending-pro-summary-grid">
      {summaryCards.map((card) => (
        <div key={card.label} className={`pending-pro-summary-card ${card.tone}`}>
          <span className="material-symbols-outlined">{card.icon}</span>

          <div>
            <strong>{loading ? "..." : card.value}</strong>
            <p>{card.label}</p>
          </div>
        </div>
      ))}
    </section>
  );
}

export function PendingControls({ tabs, activeTab, setActiveTab, search, setSearch, currentTab, t }) {
  return (
    <section className="pending-pro-control-panel">
      <div className="pending-pro-tabs">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            className={`pending-pro-tab ${activeTab === tab.key ? "active" : ""}`}
            type="button"
            onClick={() => setActiveTab(tab.key)}
          >
            <span className="material-symbols-outlined">{tab.icon}</span>
            <span>{tab.shortLabel}</span>
            <b>{tab.count}</b>
          </button>
        ))}
      </div>

      <div className="pending-pro-search">
        <span className="material-symbols-outlined">search</span>
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("manager.pending.searchPlaceholder", { category: currentTab.label.toLowerCase() })}
        />
      </div>
    </section>
  );
}

export function PendingContentHead({ currentTab, activeCount, t }) {
  return (
    <div className="pending-pro-content-head">
      <div>
        <h3>{currentTab.label}</h3>
        <p>
          {t("manager.pending.contentCount", { count: activeCount, category: currentTab.label.toLowerCase() })}
        </p>
      </div>

      <span className="pending-pro-badge">
        {t("manager.pending.pendingCount", { count: currentTab.count })}
      </span>
    </div>
  );
}
