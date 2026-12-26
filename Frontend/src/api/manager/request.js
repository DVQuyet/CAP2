import { apiRequest } from "../../services/api";
import i18n from "../../i18n/i18n";
import { showCenteredGenealogyNotice } from "./notice.js";

export const BASE_URL = "/api/manager";

export const asArray = (value) => (Array.isArray(value) ? value : []);
const apiError = (key) => i18n.t(`tree.apiErrors.${key}`); // dịch lúc tạo lỗi

const isHistoricalRelationWarning = (error) => {
  const data = error?.data || error?.response?.data || {};
  return Boolean(data.requiresConfirmation || error?.requiresConfirmation) && data.level === "warning";
};

const markNoticeShown = (error) => {
  if (error && typeof error === "object") {
    error.__centeredNoticeShown = true;
  }
  return error;
};

const mergeForceSaveFlag = (options = {}, confirmation = null) => {
  let body = {};
  if (options.body) {
    try {
      body = typeof options.body === "string" ? JSON.parse(options.body) : options.body;
    } catch (_) {
      body = {};
    }
  }
  const extra = confirmation && typeof confirmation === "object"
    ? {
      historicalOverrideReason: confirmation.reason || "",
      override_source_type: confirmation.sourceType || "",
      override_source_note: confirmation.sourceNote || "",
    }
    : {};
  return {
    ...options,
    body: JSON.stringify({
      ...(body || {}),
      ...extra,
      forceSaveHistoricalRelation: true,
    }),
  };
};

export const requestWithHistoricalConfirmation = async (endpoint, options = {}, fallbackError = apiError("requestFailed")) => {
  try {
    return await request(endpoint, options, fallbackError);
  } catch (error) {
    if (!isHistoricalRelationWarning(error)) throw error;

    const message =
      error?.data?.message ||
      error?.message ||
      i18n.t("relationNotice.confirmMessage");

    const reasonRequired = Boolean(error?.data?.reasonRequired);
    const confirmation = await showCenteredGenealogyNotice({
      message,
      title: reasonRequired ? i18n.t("relationNotice.reasonTitle") : i18n.t("relationNotice.warningTitle"),
      type: "warning",
      confirm: true,
      withReason: reasonRequired,
      confirmLabel: reasonRequired ? i18n.t("relationNotice.saveWithReason") : i18n.t("relationNotice.saveAnyway"),
    });
    const ok = typeof confirmation === "object" ? confirmation.ok && Boolean(confirmation.reason) : confirmation;
    if (!ok) {
      const cancelError = new Error(apiError("relationSaveCancelled"));
      cancelError.data = error?.data || null;
      cancelError.status = error?.status || 409;
      cancelError.code = "HISTORICAL_RELATION_CONFIRMATION_CANCELLED";
      throw markNoticeShown(cancelError);
    }

    return request(endpoint, mergeForceSaveFlag(options, typeof confirmation === "object" ? confirmation : null), fallbackError);
  }
};

export const request = async (endpoint, options = {}, fallbackError = apiError("requestFailed")) => {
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

    if (
      normalizedError.data?.level === "error" &&
      normalizedError.data?.message &&
      typeof window !== "undefined"
    ) {
      await showCenteredGenealogyNotice({
        message: normalizedError.data.message,
        title: i18n.t("relationNotice.errorTitle"),
        type: "error",
        confirm: false,
      });
      markNoticeShown(normalizedError);
    }

    throw normalizedError;
  }
};
