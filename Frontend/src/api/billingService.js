import { apiRequest } from "../services/api";
import i18n from "../i18n/i18n";

const BASE_URL = "/api/billing";

const request = async (endpoint, options = {}, fallbackError = i18n.t("apiErrors.billing.request")) => {
  try {
    return await apiRequest(`${BASE_URL}${endpoint}`, options);
  } catch (error) {
    const normalizedError = new Error(error?.message || fallbackError);

    normalizedError.code =
      error?.code ||
      error?.data?.code ||
      error?.response?.data?.code ||
      null;

    normalizedError.data =
      error?.data ||
      error?.response?.data ||
      null;

    normalizedError.status =
      error?.status ||
      error?.response?.status ||
      null;

    normalizedError.billing =
      error?.billing ||
      error?.data?.billing ||
      error?.response?.data?.billing ||
      null;

    throw normalizedError;
  }
};

export const getBillingPlans = () => {
  return request("/plans", {}, i18n.t("apiErrors.billing.loadPlans"));
};

export const getClanBilling = (clanId) => {
  return request(
    `/clans/${clanId}`,
    {},
    i18n.t("apiErrors.billing.loadClanPlan")
  );
};

export const getClanPayments = (clanId) => {
  return request(
    `/clans/${clanId}/payments`,
    {},
    i18n.t("apiErrors.billing.loadPayments")
  );
};

export const manualUpgradeClan = (clanId, payload) => {
  return request(
    `/admin/clans/${clanId}/manual-upgrade`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
    i18n.t("apiErrors.billing.manualUpgrade")
  );
};

export const createBillingPlan = (payload) => {
  return request(
    `/admin/plans`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    i18n.t("apiErrors.billing.createPlan")
  );
};

export const updateBillingPlan = (planId, payload) => {
  return request(
    `/admin/plans/${planId}`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    },
    i18n.t("apiErrors.billing.updatePlan")
  );
};
