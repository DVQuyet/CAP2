import { apiRequest } from "../services/api";
import i18n from "../i18n/i18n";

const BASE_URL = "/api/payments";

const request = async (endpoint, options = {}, fallbackError = i18n.t("apiErrors.payment.request")) => {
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

    throw normalizedError;
  }
};

export const createSepayPayment = (payload) => {
  return request(
    "/sepay/create",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    i18n.t("apiErrors.payment.createSepay")
  );
};

export const getPaymentStatus = (orderCode) => {
  return request(
    `/status/${encodeURIComponent(orderCode)}`,
    {},
    i18n.t("apiErrors.payment.checkStatus")
  );
};

export const cancelPendingPayment = (paymentId) => {
  return request(
    `/${paymentId}/cancel`,
    {
      method: "PATCH",
    },
    i18n.t("apiErrors.payment.cancelPending")
  );
};