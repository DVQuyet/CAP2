// Chuyển nguyên văn từ api/managerService.js (E7.3); dùng chung hàm request của managerService.
import i18n from "../../i18n/i18n";
import { buildApiUrl } from "../../services/api";
import { getTreeEditKeyHeader } from "../../services/treeEditSession";
import { MANAGER_BASE_URL, managerRequest, managerRequestWithConfirmation } from "../../api/managerService";
import { layoutPositions } from "./utils/tree-editor/treeEditorOps.js";

const apiError = (key) => i18n.t(`tree.apiErrors.${key}`); // dịch theo ngôn ngữ lúc gọi
export { getManagerTree, updateManagerClanInfo } from "../../api/managerService";
export { commitGedcomImport, previewGedcomImport } from "./gedcomImportApi";

export const getActiveTreeEditKeysAPI = (clanId) => {
  const query = clanId ? `?clan_id=${encodeURIComponent(clanId)}` : "";
  return managerRequest(`/tree-edit-keys${query}`, {}, apiError("loadEditKeys"));
};

export const createTreeEditKeyAPI = (memberAccountIds) => {
  const ids = Array.isArray(memberAccountIds) ? memberAccountIds : [memberAccountIds];

  const uniqueIds = [
    ...new Set(
      ids
        .map((id) => Number(id))
        .filter((id) => Number.isFinite(id) && id > 0)
    ),
  ];

  return managerRequest(
    "/tree-edit-keys",
    {
      method: "POST",
      headers: getTreeEditKeyHeader(),
      body: JSON.stringify(
        uniqueIds.length === 1
          ? { member_account_id: uniqueIds[0], member_account_ids: uniqueIds }
          : { member_account_ids: uniqueIds }
      ),
    },
    apiError("createEditKey")
  );
};

export const archiveMemberAPI = (accountId, reason) =>
  managerRequest(
    `/members/${accountId}/archive`,
    {
      method: "POST",
      body: JSON.stringify({ reason }),
    },
    apiError("archiveMember")
  );

export const getArchivedMembersAPI = () =>
  managerRequest("/members-archive", {}, apiError("loadArchive"));

export const deleteArchivedMemberAPI = (archiveId) =>
  managerRequest(
    `/members-archive/${archiveId}`,
    {
      method: "DELETE",
    },
    apiError("purgeArchive")
  );

export const deleteAllArchivedMembersAPI = () =>
  managerRequest(
    `/members-archive`,
    {
      method: "DELETE",
    },
    apiError("purgeAllArchive")
  );

export const restoreArchivedMemberAPI = (archiveId) =>
  managerRequest(
    `/members-archive/${archiveId}/restore`,
    {
      method: "POST",
    },
    apiError("restoreMember")
  );

// Xem trước thay đổi quan hệ: lỗi, cảnh báo, thông báo và các thay đổi đời (không ghi gì).
export const previewRelationsAPI = (data) =>
  managerRequest(
    "/people/link/preview",
    {
      method: "POST",
      headers: getTreeEditKeyHeader(),
      body: JSON.stringify(data),
    },
    apiError("precheckRelation")
  );

const clanQuery = (clanId) => (clanId ? `?clan_id=${encodeURIComponent(clanId)}` : "");

export const auditFamilyTreeAPI = (clanId, signal) =>
  managerRequest(`/tree/audit${clanQuery(clanId)}`, { method: "GET", signal }, apiError("audit"));

export const recomputeGenerationsAPI = (clanId) =>
  managerRequest(
    `/tree/recompute-generations${clanQuery(clanId)}`,
    { method: "POST", body: JSON.stringify({ clan_id: clanId }) },
    apiError("updateGeneration")
  );

export const getGenealogyPolicyAPI = (clanId, signal) =>
  managerRequest(`/tree/genealogy-policy${clanQuery(clanId)}`, { method: "GET", signal }, apiError("loadPolicy"));

export const updateGenealogyPolicyAPI = (clanId, policy) =>
  managerRequest(
    `/tree/genealogy-policy${clanQuery(clanId)}`,
    { method: "PUT", body: JSON.stringify({ clan_id: clanId, policy }) },
    apiError("savePolicy")
  );

export const listRelationOverridesAPI = (clanId, signal) =>
  managerRequest(`/tree/relation-overrides${clanQuery(clanId)}`, { method: "GET", signal }, apiError("loadOverrides"));

export const createPersonAPI = (data) =>
  managerRequestWithConfirmation(
    "/people",
    {
      method: "POST",
      headers: getTreeEditKeyHeader(),
      body: JSON.stringify(data),
    },
    apiError("createPerson")
  );

export const linkRelationsAPI = (data) =>
  managerRequestWithConfirmation(
    "/people/link",
    {
      method: "PATCH",
      headers: getTreeEditKeyHeader(),
      body: JSON.stringify(data),
    },
    apiError("linkRelation")
  );

export const updatePersonAPI = (personId, data) =>
  managerRequestWithConfirmation(
    `/people/${personId}`,
    {
      method: "PATCH",
      headers: getTreeEditKeyHeader(),
      body: JSON.stringify(data),
    },
    apiError("updatePerson")
  );

export const saveTreeLayoutAPI = (people = [], clanId, options = {}) =>
  managerRequest(
    clanId ? `/clans/${clanId}/family-tree/layout` : "/people/layout",
    {
      method: "PATCH",
      headers: getTreeEditKeyHeader(),
      body: JSON.stringify({
        positions: layoutPositions(people),
        clan_id: clanId,
        client_layout_id: options.clientLayoutId || options.client_layout_id,
        line_routes: options.lineRoutes || options.line_routes,
        card_sizes: options.cardSizes || options.card_sizes,
        tree_style: options.treeStyle || options.tree_style,
      }),
    },
    apiError("saveLayout")
  );

export const saveTreeLayoutBatchAPI = (data = {}) =>
  managerRequest(
    "/tree/layout/batch",
    {
      method: "POST",
      headers: getTreeEditKeyHeader(),
      body: JSON.stringify(data),
    },
    apiError("saveLayout")
  );

export const deletePersonAPI = (personId) =>
  managerRequest(
    `/people/${personId}`,
    {
      method: "DELETE",
      headers: getTreeEditKeyHeader(),
    },
    apiError("deletePerson")
  );

// Tải file GEDCOM 5.5.1 của dòng họ (chỉ xuất). Trả { blob, filename } để trang tự lưu.
export const downloadTreeGedcom = async () => {
  const token = localStorage.getItem("auth_token");
  const response = await fetch(buildApiUrl(`${MANAGER_BASE_URL}/tree/export.gedcom`), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw Object.assign(new Error(data.message || apiError("exportGedcom")), { status: response.status });
  }
  const disposition = response.headers.get("Content-Disposition") || "";
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  let filename = "gia-pha.ged";
  try {
    if (encoded) filename = decodeURIComponent(encoded[1]);
  } catch {
    // giữ tên mặc định
  }
  return { blob: await response.blob(), filename };
};
