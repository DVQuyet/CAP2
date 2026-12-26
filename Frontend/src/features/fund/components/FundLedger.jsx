import { rowLikeProps } from "../../../shared/utils/a11yClick";
import { formatDateVN } from "../../../shared/utils/dateFormat";
import { formatCurrency } from "../model/fundLogic.js";

export default function FundLedger({ t, mainLedgerTransactions, setSelectedTransaction, translateMethod }) {
  return (
    <section>
      <h3 className="section-title">{t("fund.ledger.title")}</h3>

      <div className="glass-card ledger-box" style={{padding: 0, overflow: 'hidden'}}>
        <div className="ledger-scroll-wrapper" style={{maxHeight: '500px', overflowY: 'auto'}}>
        <table className="fund-table-v3 ui-table-cards">
          <thead>
            <tr>
              <th>{t("fund.ledger.transaction")}</th>
              <th>{t("fund.ledger.amount")}</th>
              <th>{t("fund.ledger.method")}</th>
            </tr>
          </thead>

          <tbody>
            {mainLedgerTransactions.map((tx) => (
              <tr {...rowLikeProps} key={`${tx.type}-${tx.id}`} onClick={() => setSelectedTransaction(tx)} style={{ cursor: 'pointer' }}>
                <td data-label={t("fund.ledger.transaction")}>
                  <div className="tx-name">{tx.note || t("fund.ledger.generalExpense")}</div>

                  <div className="tx-date">
                    {tx.person_name && (
                      <span className="tx-person-pill">{tx.person_name}</span>
                    )}
                    <span className="method-pill" style={{ background: 'rgba(52, 152, 219, 0.1)', color: '#2980b9' }}>
                      {tx.campaign_name || t("fund.ledger.generalFund")}
                    </span>
                    {formatDateVN(tx.date)}
                  </div>
                </td>

                <td className={`tx-val ${tx.type}`} data-label={t("fund.ledger.amount")}>
                  {tx.type === "income" ? "+" : "-"}
                  {formatCurrency(tx.amount)}
                </td>

                <td data-label={t("fund.ledger.method")}>
                  <span className="method-pill" style={{
                    background: tx.method === "Chuyển khoản" ? 'rgba(52, 152, 219, 0.1)' : 'rgba(39, 174, 96, 0.1)',
                    color: tx.method === "Chuyển khoản" ? '#2980b9' : '#27ae60'
                  }}>
                    {translateMethod(tx.method || "Tiền mặt")}
                  </span>
                </td>
              </tr>
            ))}

            {!mainLedgerTransactions.length && (
              <tr>
                <td colSpan="3" className="table-empty">
                  {t("fund.ledger.noTransaction")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
      </div>
    </section>
  );
}
