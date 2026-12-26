import { formatCurrency } from "../model/fundLogic.js";

export default function FundStats({ t, currentBalance, totalIncome, totalExpense, activeCampaignCount }) {
  return (
    <div className="fund-quick-stats compact-stats">
      <div className="quick-stat-card balance-card">
        <div className="quick-stat-icon">
          <span className="material-symbols-outlined">account_balance_wallet</span>
        </div>
        <div>
          <p>{t("fund.stats.balance")}</p>
          <strong>{formatCurrency(currentBalance)}</strong>
        </div>
      </div>

      <div className="quick-stat-card income-card">
        <div className="quick-stat-icon">
          <span className="material-symbols-outlined">trending_up</span>
        </div>
        <div>
          <p>{t("fund.stats.totalIncome")}</p>
          <strong>{formatCurrency(totalIncome)}</strong>
        </div>
      </div>

      <div className="quick-stat-card expense-card">
        <div className="quick-stat-icon">
          <span className="material-symbols-outlined">trending_down</span>
        </div>
        <div>
          <p>{t("fund.stats.totalExpense")}</p>
          <strong>{formatCurrency(totalExpense)}</strong>
        </div>
      </div>

      <div className="quick-stat-card campaign-mini-card">
        <div className="quick-stat-icon">
          <span className="material-symbols-outlined">flag</span>
        </div>
        <div>
          <p>{t("fund.stats.activeCampaigns")}</p>
          <strong>{activeCampaignCount}</strong>
        </div>
      </div>
    </div>
  );
}
