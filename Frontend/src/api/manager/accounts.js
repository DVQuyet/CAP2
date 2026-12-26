import i18n from "../../i18n/i18n";
import { request, requestWithHistoricalConfirmation } from "./request.js";

export const getMembers = () => request("/members", {}, i18n.t("apiErrors.manager.loadMembers"));

export const createMember = (payload) =>
  request(
    "/members",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    i18n.t("apiErrors.manager.createMember")
  );

export const getMemberRelations = (accountId) =>
  request(`/members/${accountId}/relations`, {}, i18n.t("apiErrors.manager.loadRelations"));

export const updateMemberRelations = (accountId, body) =>
  requestWithHistoricalConfirmation(
    `/members/${accountId}/relations`,
    {
      method: "PUT",
      body: JSON.stringify(body),
    },
    i18n.t("apiErrors.manager.saveRelations")
  );

export const getMemberDetail = (accountId) =>
  request(`/members/${accountId}`, {}, i18n.t("apiErrors.manager.loadMemberDetail"));

export const updateMemberByManager = (accountId, body) =>
  requestWithHistoricalConfirmation(
    `/members/${accountId}`,
    {
      method: "PUT",
      body: JSON.stringify(body),
    },
    i18n.t("apiErrors.manager.updateMember")
  );
