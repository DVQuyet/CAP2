import i18n from "../../i18n/i18n";
import { request } from "./request.js";

export const getFundOverviewAPI = () =>
  request("/fund/overview", {}, i18n.t("apiErrors.manager.loadFundOverview"));

export const getFundStatsAPI = () =>
  request("/fund/stats", {}, i18n.t("apiErrors.manager.loadFundStats"));

export const getFundTransactionsAPI = () =>
  request("/fund/transactions", {}, i18n.t("apiErrors.manager.loadFundTransactions"));

export const addFundIncomeAPI = (payload) =>
  request(
    "/fund/income",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    i18n.t("apiErrors.manager.addIncome")
  );

export const addFundExpenseAPI = (payload) =>
  request(
    "/fund/expense",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    i18n.t("apiErrors.manager.addExpense")
  );
