import DateInput from "../../../shared/components/DateInput";
import { notify } from "../../../shared/utils/toast";
import { formatMoneyInput } from "../model/fundLogic.js";
import FundModalClose from "./FundModalClose";

function ExpenseAmountAndDate({ t, generalTx, setGeneralTx }) {
  return (
    <div className="form-row-2">
      <div className="form-group">
        <label>{t("fund.modal.cashExpense.amount")}</label>

        <input aria-label={t("fund.modal.cashExpense.amount")}
          type="text"
          inputMode="numeric"
          required
          value={generalTx.amount}
          onChange={(e) =>
            setGeneralTx({
              ...generalTx,
              amount: formatMoneyInput(e.target.value)
            })
          }
          placeholder={t("fund.modal.placeholders.amountPerMember")}
        />
      </div>

      <div className="form-group">
        <label>{t("fund.modal.cashExpense.date")}</label>

        <DateInput
          required
          value={generalTx.date}
          onChange={(e) =>
            setGeneralTx({
              ...generalTx,
              date: e.target.value
            })
          }
        />
      </div>
    </div>
  );
}

function ExpenseCategoryAndCampaign({ t, generalTx, setGeneralTx, campaigns }) {
  return (
    <div className="form-row-2">
      <div className="form-group">
        <label>{t("fund.modal.cashExpense.category")}</label>

        <select aria-label={t("fund.modal.cashExpense.category")}
          value={generalTx.category}
          onChange={(e) =>
            setGeneralTx({
              ...generalTx,
              category: e.target.value
            })
          }
        >
          <option value="Khác">{t("common.other")}</option>
          <option value="Sự kiện">{t("common.event")}</option>
          <option value="Khuyến học">{t("fund.modal.cashExpense.categories.study")}</option>
          <option value="Thăm hỏi">{t("fund.modal.cashExpense.categories.visit")}</option>
          <option value="Vận hành">{t("fund.modal.cashExpense.categories.ops")}</option>
        </select>
      </div>

      <div className="form-group">
        <label>{t("fund.modal.cashExpense.campaign")}</label>

        <select aria-label={t("fund.modal.cashExpense.campaign")}
          value={generalTx.campaign_id}
          onChange={(e) =>
            setGeneralTx({
              ...generalTx,
              campaign_id: e.target.value
            })
          }
        >
          <option value="">{t("fund.modal.cashExpense.noCampaign")}</option>

          {campaigns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.year})
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

function RecipientPanelHead({ t, generalTx, setGeneralTx, getManagerPersonId }) {
  return (
    <div className="recipient-panel-head">
      <div>
        <strong>{t("fund.modal.cashExpense.recipientTitle")}</strong>
        <span>
          {t("fund.modal.cashExpense.recipientDesc")}
        </span>
      </div>

      <button
        type="button"
        className={`quick-manager-btn ${generalTx.paid_to_manager ? "active" : ""}`}
        onClick={() => {
          const managerPersonId = getManagerPersonId();

          if (!managerPersonId) {
            notify(
              t("fund.messages.managerPersonIdNotFound")
            );
            return;
          }

          setGeneralTx({
            ...generalTx,
            recipient_person_id: String(managerPersonId),
            paid_to_manager: true
          });
        }}
      >
        <span className="material-symbols-outlined">admin_panel_settings</span>
        {t("fund.modal.cashExpense.quickManager")}
      </button>
    </div>
  );
}

function RecipientPanel({ t, generalTx, setGeneralTx, members, getManagerPersonId }) {
  return (
    <div className="recipient-panel">
      <RecipientPanelHead
        t={t}
        generalTx={generalTx}
        setGeneralTx={setGeneralTx}
        getManagerPersonId={getManagerPersonId}
      />

      <div className="form-group">
        <label>{t("fund.modal.cashExpense.recipient")}</label>

        <select aria-label={t("fund.modal.cashExpense.recipient")}
          value={generalTx.recipient_person_id}
          disabled={!members.length}
          onChange={(e) => {
            const managerPersonId = getManagerPersonId();

            setGeneralTx({
              ...generalTx,
              recipient_person_id: e.target.value,
              paid_to_manager: String(e.target.value) === String(managerPersonId)
            });
          }}
        >
          <option value="">
            {members.length
              ? t("fund.modal.cashExpense.selectRecipient")
              : t("fund.modal.cashExpense.loadingMembers")}
          </option>

          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.display_name}
            </option>
          ))}
        </select>

        {!members.length && (
          <div className="member-help-text">
            {t("fund.modal.cashExpense.noMemberData")}
          </div>
        )}
      </div>

      <div className="form-group">
        <label>{t("fund.modal.cashExpense.purpose")}</label>

        <textarea aria-label={t("fund.modal.cashExpense.purpose")}
          value={generalTx.purpose_note}
          onChange={(e) =>
            setGeneralTx({
              ...generalTx,
              purpose_note: e.target.value
            })
          }
          rows="2"
          placeholder={t("fund.modal.cashExpense.purposePlaceholder")}
        />
      </div>
    </div>
  );
}

function ExpenseInternalNote({ t, generalTx, setGeneralTx }) {
  return (
    <div className="form-group">
      <label>{t("fund.modal.cashExpense.internalNote")}</label>

      <textarea aria-label={t("fund.modal.cashExpense.internalNote")}
        required
        value={generalTx.note}
        onChange={(e) =>
          setGeneralTx({
            ...generalTx,
            note: e.target.value
          })
        }
        rows="2"
        placeholder={t("fund.modal.cashExpense.internalNotePlaceholder")}
      />
    </div>
  );
}

export default function CashExpenseModal({
  t, generalTx, setGeneralTx, campaigns, members, getManagerPersonId,
  setShowGeneralForm, handleGeneralTx, submitting
}) {
  return (
    <div className="fund-modal-v2" onClick={() => setShowGeneralForm(false)}>
      <div className="modal-glass cash-expense-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header-v2">
          <div>
            <h3>{t("fund.modal.cashExpense.title")}</h3>
            <p className="modal-subtitle">
              {t("fund.modal.cashExpense.subtitle")}
            </p>
          </div>

          <FundModalClose onClose={() => setShowGeneralForm(false)} />
        </div>

        <div className="modal-body-v2">
          <form onSubmit={handleGeneralTx} className="premium-form">
            <div className="expense-summary-card">
              <span className="material-symbols-outlined">payments</span>

              <div>
                <strong>{t("fund.modal.cashExpense.summaryTitle")}</strong>
                <p>{t("fund.modal.cashExpense.summaryDesc")}</p>
              </div>
            </div>

            <ExpenseAmountAndDate
              t={t}
              generalTx={generalTx}
              setGeneralTx={setGeneralTx}
            />

            <ExpenseCategoryAndCampaign
              t={t}
              generalTx={generalTx}
              setGeneralTx={setGeneralTx}
              campaigns={campaigns}
            />

            <RecipientPanel
              t={t}
              generalTx={generalTx}
              setGeneralTx={setGeneralTx}
              members={members}
              getManagerPersonId={getManagerPersonId}
            />

            <ExpenseInternalNote
              t={t}
              generalTx={generalTx}
              setGeneralTx={setGeneralTx}
            />

            <button
              type="submit"
              className="btn-premium btn-green submit-wide"
              disabled={submitting}
            >
              {t("fund.modal.cashExpense.confirm")}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
