import { buttonLikeProps } from "../../../shared/utils/a11yClick";
import { formatDateVN } from "../../../shared/utils/dateFormat";
import LoadingState from "../../../shared/components/LoadingState";
import ErrorState from "../../../shared/components/ErrorState";
import { formatMemberCurrency, getContributionUnitLabel, getMethodLabel, paymentMethods } from "../model/memberFund.js";

// Dòng báo trống trên nền tối của trang thành viên.
function FundEmpty({ children }) {
  return <p style={{ margin: 0, padding: '1rem', textAlign: 'center', color: 'var(--color-cream-1)' }}>{children}</p>;
}

// Các đợt thu đang mở.
export function MemberCampaigns({ t, campaigns, loading, loadError, loadData, openPayModal }) {
  const openCampaigns = campaigns.filter(c => c.status === 'open');
  return (
    <section>
      <h2 className="section-title">{t("fund.member.sections.obligations")}</h2>
      {loading && <LoadingState variant="cards" count={2} />}
      {!loading && loadError && <ErrorState error={loadError} onRetry={loadData} />}
      {!loading && !loadError && !openCampaigns.length && <FundEmpty>{t("fund.member.noOpenCampaign")}</FundEmpty>}
      <div className="member-campaign-grid">
        {openCampaigns.map(c => (
          <div key={c.id} className="glass-card campaign-member-v2">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <span className="year-pill">{c.year}</span>
              <span className="deadline-tag" style={{ fontSize: '0.8rem', color: '#ff7675', fontWeight: 'bold' }}>
                {t("fund.member.labels.deadline")}: {formatDateVN(c.deadline)}
              </span>
            </div>
            <h4 style={{ fontSize: '1.3rem', marginBottom: '1rem', color: 'var(--fund-text)' }}>{c.name}</h4>
            <div className="card-info-box">
              <div className="info-row">
                <label>{t("fund.member.labels.amountPerUnit")}</label>
                <strong style={{ color: 'var(--fund-text)' }}>{formatMemberCurrency(c.amount_per_member)}</strong>
              </div>
              <div className="info-row">
                <label>{t("fund.member.labels.target")}</label>
                <span style={{ color: 'var(--fund-text)' }}>{getContributionUnitLabel(c.contribution_unit_definition, t)}</span>
              </div>
              <div className="info-row" style={{ marginTop: '8px', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '8px' }}>
                <label style={{ color: '#ff7675' }}>{t("fund.campaigns.spent")}</label>
                <strong style={{ color: '#ff7675' }}>{formatMemberCurrency(c.spent_amount)}</strong>
              </div>
              <div className="info-row">
                <label style={{ color: '#2ecc71' }}>{t("fund.campaigns.balance")}</label>
                <strong style={{ color: '#2ecc71' }}>{formatMemberCurrency(c.balance)}</strong>
              </div>
            </div>
            <button className="btn-premium btn-green" style={{ width: '100%', marginTop: '1.5rem' }} onClick={() => openPayModal(c)}>
              {t("fund.member.actions.payNow")}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

// Sổ thu chi công khai.
export function MemberLedger({ t, mainLedgerTransactions, setSelectedTransaction }) {
  return (
    <section>
      <h2 className="section-title">{t("fund.member.sections.transparency")}</h2>
      <div className="glass-card ledger-box" style={{ padding: '1rem', background: 'rgba(17, 20, 32, 0.6)' }}>
        <div className="tx-scroller" style={{ maxHeight: '600px', overflowY: 'auto' }}>
          {mainLedgerTransactions.map(tx => (
            <div {...buttonLikeProps} key={`${tx.type}-${tx.id}`} className={`tx-card-v2 ${tx.type}`} onClick={() => setSelectedTransaction(tx)} style={{ cursor: 'pointer' }}>
              <div className="tx-main">
                <div className="tx-note">{tx.note || t("fund.member.ledger.defaultNote")}</div>
                <div className="tx-meta">
                  {formatDateVN(tx.date)}
                  <span style={{marginLeft: '8px', padding: '2px 6px', borderRadius: '4px', background: 'rgba(255,255,255,0.1)', fontSize: '0.7rem'}}>
                    {tx.campaign_name || t("fund.ledger.generalFund")}
                  </span>
                  <span style={{
                    marginLeft: '8px', 
                    padding: '2px 6px', 
                    borderRadius: '4px', 
                    background: tx.method === paymentMethods.transfer ? 'rgba(52, 152, 219, 0.2)' : 'rgba(46, 204, 113, 0.2)', 
                    color: tx.method === paymentMethods.transfer ? '#3498db' : '#2ecc71', 
                    fontSize: '0.7rem'
                  }}>
                    {getMethodLabel(tx.method, t)}
                  </span>
                </div>
              </div>
              <div className="tx-amount" style={{ textAlign: 'right' }}>
                <div style={{ fontWeight: 'bold', color: tx.type === 'income' ? '#2ecc71' : '#ff7675' }}>
                  {tx.type === 'income' ? '+' : '-'}{formatMemberCurrency(tx.amount)}
                </div>
                {tx.status === 'pending' && <span className="pending-label">{t("fund.member.ledger.pending")}</span>}
              </div>
            </div>
          ))}
          {!mainLedgerTransactions.length && <FundEmpty>{t("fund.ledger.noTransaction")}</FundEmpty>}
        </div>
      </div>
    </section>
  );
}
