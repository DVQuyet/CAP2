import i18n from "../../i18n/i18n";
import { getTreeEditKeyHeader } from "../../services/treeEditSession";
import { request, requestWithHistoricalConfirmation } from "./request.js";

export const getManagerTree = (clanId) => {
  const query = clanId ? `?clan_id=${encodeURIComponent(clanId)}` : "";
  return request(`/tree${query}`, {}, i18n.t("apiErrors.manager.loadTree"));
};

export const getManagerClanInfo = () =>
  request("/clan-info", {}, i18n.t("apiErrors.manager.loadClanInfo"));

export const updateManagerClanInfo = (payload) =>
  request(
    "/clan-info",
    {
      method: "PUT",
      body: JSON.stringify(payload),
    },
    i18n.t("apiErrors.manager.updateClanInfo")
  );

export const describeKinshipAPI = (clanId, sourcePersonId, targetPersonId) =>
  request(
    `/tree/kinship?source_person_id=${encodeURIComponent(sourcePersonId)}&target_person_id=${encodeURIComponent(targetPersonId)}${clanId ? `&clan_id=${encodeURIComponent(clanId)}` : ""}`,
    { method: "GET" },
    i18n.t("apiErrors.manager.describeKinship")
  );

export const updatePersonPositionAPI = (personId, data) =>
  request(
    `/people/${personId}/position`,
    {
      method: "PATCH",
      headers: getTreeEditKeyHeader(),
      body: JSON.stringify(data),
    },
    i18n.t("apiErrors.manager.savePosition")
  );

export const createFamilyAPI = (data) =>
  requestWithHistoricalConfirmation(
    "/families",
    {
      method: "POST",
      headers: getTreeEditKeyHeader(),
      body: JSON.stringify(data),
    },
    i18n.t("apiErrors.manager.createFamily")
  );

export const addFamilyChildAPI = (familyId, data) =>
  request(
    `/families/${familyId}/children`,
    {
      method: "POST",
      headers: getTreeEditKeyHeader(),
      body: JSON.stringify(data),
    },
    i18n.t("apiErrors.manager.addFamilyChild")
  );

// Gợi ý người trùng lặp (chỉ đọc) và đánh dấu "không trùng"; không có thao tác gộp.
export const getDuplicateCandidates = ({ limit = 20, offset = 0, clanId } = {}) =>
  request(`/tree/duplicates?limit=${encodeURIComponent(limit)}&offset=${encodeURIComponent(offset)}${clanId ? `&clan_id=${encodeURIComponent(clanId)}` : ""}`, {}, i18n.t("apiErrors.manager.loadDuplicates"));

export const dismissDuplicatePair = (personAId, personBId, clanId) =>
  request("/tree/duplicates/dismiss", {
    method: "POST",
    body: JSON.stringify({ person_a_id: personAId, person_b_id: personBId, clan_id: clanId || undefined }),
  }, i18n.t("apiErrors.manager.dismissDuplicate"));
