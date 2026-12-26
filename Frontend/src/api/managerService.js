import { apiRequest } from "../services/api";
import { getTreeEditKeyHeader } from "../services/treeEditSession";
import i18n from "../i18n/i18n";

const BASE_URL = "/api/manager";

const asArray = (value) => (Array.isArray(value) ? value : []);
const apiError = (key) => i18n.t(`tree.apiErrors.${key}`); // dịch lúc tạo lỗi

const ensureCenteredNoticeStyles = () => {
  if (typeof document === "undefined" || document.getElementById("genealogy-centered-notice-style")) return;
  const style = document.createElement("style");
  style.id = "genealogy-centered-notice-style";
  style.textContent = `
    .genealogy-notice-overlay {
      position: fixed;
      inset: 0;
      z-index: var(--z-confirm);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      background: rgba(15, 23, 42, 0.48);
      backdrop-filter: blur(2px);
    }
    .genealogy-notice-card {
      width: min(520px, 100%);
      background: #ffffff;
      color: #111827;
      border-radius: 18px;
      box-shadow: 0 22px 70px rgba(15, 23, 42, 0.35);
      padding: 24px;
      text-align: center;
      font-family: inherit;
      animation: genealogyNoticePop 160ms ease-out;
    }
    .genealogy-notice-icon {
      width: 46px;
      height: 46px;
      margin: 0 auto 12px;
      border-radius: 999px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 24px;
      font-weight: 800;
      background: #fee2e2;
      color: #dc2626;
    }
    .genealogy-notice-card.is-warning .genealogy-notice-icon {
      background: #fef3c7;
      color: #d97706;
    }
    .genealogy-notice-title {
      margin: 0 0 10px;
      font-size: 20px;
      font-weight: 800;
    }
    .genealogy-notice-message {
      margin: 0;
      font-size: 15px;
      line-height: 1.55;
      white-space: pre-line;
    }
    .genealogy-notice-actions {
      display: flex;
      justify-content: center;
      gap: 12px;
      margin-top: 22px;
      flex-wrap: wrap;
    }
    .genealogy-notice-btn {
      border: 0;
      border-radius: 999px;
      padding: 10px 22px;
      font-weight: 700;
      cursor: pointer;
      background: #e5e7eb;
      color: #111827;
    }
    .genealogy-notice-btn.primary {
      background: #2563eb;
      color: #ffffff;
    }
    .genealogy-notice-btn.danger {
      background: #dc2626;
      color: #ffffff;
    }
    .genealogy-notice-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .genealogy-notice-reason {
      display: grid;
      gap: 8px;
      margin-top: 16px;
      text-align: left;
      font-size: 13px;
      font-weight: 700;
    }
    .genealogy-notice-reason textarea,
    .genealogy-notice-reason select {
      width: 100%;
      box-sizing: border-box;
      border: 1px solid #d1d5db;
      border-radius: 10px;
      padding: 8px 10px;
      font: inherit;
      font-weight: 400;
    }
    @keyframes genealogyNoticePop {
      from { transform: translateY(8px) scale(0.98); opacity: 0; }
      to { transform: translateY(0) scale(1); opacity: 1; }
    }
  `;
  document.head.appendChild(style);
};

// withReason: bắt buộc nhập lý do/nguồn trước khi xác nhận (quan hệ trái quy định nhưng là dữ liệu lịch sử).
// Khi withReason, kết quả là { ok, reason, sourceType, sourceNote } thay vì true/false.
const showCenteredGenealogyNotice = ({
  message,
  title = i18n.t("relationNotice.defaultTitle"),
  type = "error",
  confirm = false,
  withReason = false,
  confirmLabel = i18n.t("relationNotice.saveHistorical"),
}) => {
  if (typeof document === "undefined") {
    return Promise.resolve(false);
  }
  ensureCenteredNoticeStyles();

  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "genealogy-notice-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.addEventListener("mousedown", (event) => {
      if (event.target === overlay) close(false);
    });

    const card = document.createElement("div");
    card.addEventListener("mousedown", (event) => event.stopPropagation());
    card.className = `genealogy-notice-card ${type === "warning" ? "is-warning" : "is-error"}`;

    const icon = document.createElement("div");
    icon.className = "genealogy-notice-icon";
    icon.textContent = type === "warning" ? "!" : "×";

    const titleEl = document.createElement("h3");
    titleEl.className = "genealogy-notice-title";
    titleEl.textContent = title;

    const messageEl = document.createElement("p");
    messageEl.className = "genealogy-notice-message";
    messageEl.textContent = message || i18n.t("apiErrors.generic");

    const actions = document.createElement("div");
    actions.className = "genealogy-notice-actions";

    let reasonInput = null;
    let sourceSelect = null;
    let sourceNoteInput = null;
    const close = (value) => {
      document.removeEventListener("keydown", onKeyDown);
      overlay.remove();
      if (!withReason) {
        resolve(value);
        return;
      }
      resolve({
        ok: Boolean(value),
        reason: reasonInput?.value?.trim() || "",
        sourceType: sourceSelect?.value || "",
        sourceNote: sourceNoteInput?.value?.trim() || "",
      });
    };

    const onKeyDown = (event) => {
      if (event.key === "Escape") close(false);
      if (!confirm && event.key === "Enter") close(true);
    };

    if (confirm) {
      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "genealogy-notice-btn";
      cancelBtn.textContent = i18n.t("common.cancel");
      cancelBtn.onclick = () => close(false);

      const okBtn = document.createElement("button");
      okBtn.type = "button";
      okBtn.className = "genealogy-notice-btn primary";
      okBtn.textContent = confirmLabel;
      okBtn.onclick = () => close(true);

      if (withReason) {
        const reasonBox = document.createElement("div");
        reasonBox.className = "genealogy-notice-reason";
        const sourceLabel = document.createElement("label");
        sourceLabel.textContent = i18n.t("relationNotice.source");
        sourceSelect = document.createElement("select");
        [
          ["paper_genealogy", i18n.t("relationNotice.sources.paperGenealogy")],
          ["document", i18n.t("relationNotice.sources.document")],
          ["oral", i18n.t("relationNotice.sources.oral")],
          ["direct", i18n.t("relationNotice.sources.direct")],
          ["unknown", i18n.t("relationNotice.sources.unknown")],
        ].forEach(([value, label]) => {
          const option = document.createElement("option");
          option.value = value;
          option.textContent = label;
          sourceSelect.append(option);
        });
        sourceLabel.append(sourceSelect);
        const noteLabel = document.createElement("label");
        noteLabel.textContent = i18n.t("relationNotice.sourceNote");
        sourceNoteInput = document.createElement("input");
        sourceNoteInput.type = "text";
        sourceNoteInput.style.cssText = "width:100%;box-sizing:border-box;border:1px solid #d1d5db;border-radius:10px;padding:8px 10px;font:inherit;font-weight:400";
        noteLabel.append(sourceNoteInput);
        const reasonLabel = document.createElement("label");
        reasonLabel.textContent = i18n.t("relationNotice.reason");
        reasonInput = document.createElement("textarea");
        reasonInput.rows = 3;
        reasonInput.placeholder = i18n.t("relationNotice.reasonPlaceholder");
        reasonLabel.append(reasonInput);
        reasonBox.append(sourceLabel, noteLabel, reasonLabel);
        card.append(reasonBox);
        okBtn.disabled = true;
        reasonInput.addEventListener("input", () => {
          okBtn.disabled = !reasonInput.value.trim();
        });
        setTimeout(() => reasonInput.focus(), 0);
      } else {
        setTimeout(() => okBtn.focus(), 0);
      }

      actions.append(cancelBtn, okBtn);
    } else {
      const okBtn = document.createElement("button");
      okBtn.type = "button";
      okBtn.className = "genealogy-notice-btn danger";
      okBtn.textContent = i18n.t("relationNotice.understood");
      okBtn.onclick = () => close(true);
      actions.append(okBtn);
      setTimeout(() => okBtn.focus(), 0);
    }

    card.prepend(icon, titleEl, messageEl);
    card.append(actions);
    overlay.append(card);
    document.body.appendChild(overlay);
    document.addEventListener("keydown", onKeyDown);
  });
};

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

const requestWithHistoricalConfirmation = async (endpoint, options = {}, fallbackError = apiError("requestFailed")) => {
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

const request = async (endpoint, options = {}, fallbackError = apiError("requestFailed")) => {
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

export const getStats = () => request("/stats", {}, i18n.t("apiErrors.manager.loadStats"));

export const getManagerTree = (clanId) => {
  const query = clanId ? `?clan_id=${encodeURIComponent(clanId)}` : "";
  return request(`/tree${query}`, {}, i18n.t("apiErrors.manager.loadTree"));
};

export const getMembers = () => request("/members", {}, i18n.t("apiErrors.manager.loadMembers"));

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

export const getPendingUsers = () =>
  request("/pending", {}, i18n.t("apiErrors.manager.loadPendingUsers"));

export const approveUserAPI = (id) =>
  request(
    `/approve/${id}`,
    {
      method: "POST",
    },
    i18n.t("apiErrors.manager.approveUser")
  );

export const rejectUserAPI = (id) =>
  request(
    `/reject/${id}`,
    {
      method: "POST",
    },
    i18n.t("apiErrors.manager.rejectUser")
  );

export const getPendingPosts = () =>
  request("/pending-posts", {}, i18n.t("apiErrors.manager.loadPendingPosts"));

export const approvePostAPI = (id) =>
  request(
    `/approve-post/${id}`,
    {
      method: "POST",
    },
    i18n.t("apiErrors.manager.approvePost")
  );

export const rejectPostAPI = (id, reason) =>
  request(
    `/reject-post/${id}`,
    {
      method: "POST",
      body: JSON.stringify({ reason }),
    },
    i18n.t("apiErrors.manager.rejectPost")
  );

export const getMediaAPI = () =>
  request("/media", {}, i18n.t("apiErrors.manager.loadMedia"));

export const getPendingReviewData = async () => {
  const [users, posts, profiles, memories] = await Promise.all([
    getPendingUsers(),
    getPendingPosts(),
    getPendingProfileUpdates(),
    getPendingMemories().catch(() => ({ memories: [] })),
  ]);

  const pendingUsers = asArray(users);
  const pendingPosts = asArray(posts);
  const pendingProfiles = asArray(profiles);
  const pendingMemories = asArray(memories?.memories || memories);

  return {
    pendingUsers,
    pendingPosts,
    pendingProfiles,
    pendingMemories,
    totalPending: pendingUsers.length + pendingPosts.length + pendingProfiles.length + pendingMemories.length,
  };
};

export const refreshPendingApprovalsAPI = () => getPendingReviewData();

export const getDashboardData = async () => {
  const [stats, pending, tasks] = await Promise.all([
    getStats(),
    getPendingReviewData(),
    getTasksAPI().catch(() => []),
  ]);

  return {
    stats: stats || {},
    ...pending,
    tasks: asArray(tasks),
  };
};

export const getMediaLibraryData = async () => asArray(await getMediaAPI());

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

export const assignTaskAPI = (data) =>
  request(
    "/assign-task",
    {
      method: "POST",
      body: JSON.stringify(data),
    },
    i18n.t("apiErrors.manager.assignTask")
  );
  
export const bulkAssignTasksAPI = (data) =>
  request(
    "/tasks/bulk-assign",
    {
      method: "POST",
      body: JSON.stringify(data),
    },
    i18n.t("apiErrors.manager.bulkAssignTasks")
  );

export const getTasksAPI = (params = {}) => {
  const query = new URLSearchParams();

  if (params.event_id) query.set("event_id", params.event_id);
  if (params.clan_id) query.set("clan_id", params.clan_id);

  const suffix = query.toString() ? `?${query.toString()}` : "";

  return request(`/tasks${suffix}`, {}, i18n.t("apiErrors.manager.loadTasks"));
};

export const completeTaskAPI = (assignmentId) =>
  request(
    `/tasks/${assignmentId}/complete`,
    {
      method: "PATCH",
    },
    i18n.t("apiErrors.manager.updateTaskStatus")
  );

export const updateAssignedTaskAPI = (taskId, data) =>
  request(
    `/tasks/${taskId}`,
    {
      method: "PUT",
      body: JSON.stringify(data),
    },
    i18n.t("apiErrors.manager.updateTask")
  );

export const deleteAssignedTaskAPI = (taskId, data = {}) =>
  request(
    `/tasks/${taskId}`,
    {
      method: "DELETE",
      body: JSON.stringify(data),
    },
    i18n.t("apiErrors.manager.deleteTask")
  );

export const getPendingProfileUpdates = () =>
  request("/pending-profiles", {}, i18n.t("apiErrors.manager.loadPendingProfiles"));

export const approveProfileUpdateAPI = (id) =>
  request(
    `/approve-profile/${id}`,
    {
      method: "POST",
    },
    i18n.t("apiErrors.manager.approveProfile")
  );

export const rejectProfileUpdateAPI = (id, reason) =>
  request(
    `/reject-profile/${id}`,
    {
      method: "POST",
      body: JSON.stringify({ reason }),
    },
    i18n.t("apiErrors.manager.rejectProfile")
  );

export const getManagerEventsAPI = (params = {}) => {
  const query = new URLSearchParams();

  if (params.clan_id) query.set("clan_id", params.clan_id);
  if (params.limit) query.set("limit", String(params.limit));
  if (params.beforeId) query.set("before_id", String(params.beforeId));

  const suffix = query.toString() ? `?${query.toString()}` : "";

  return request(`/events${suffix}`, {}, i18n.t("apiErrors.manager.loadEvents"));
};

export const createManagerEventAPI = (data) =>
  request(
    "/events",
    {
      method: "POST",
      body: JSON.stringify(data),
    },
    i18n.t("apiErrors.manager.createEvent")
  );

export const createEventTaskAPI = (eventId, data) =>
  request(
    `/events/${eventId}/tasks`,
    {
      method: "POST",
      body: JSON.stringify(data),
    },
    i18n.t("apiErrors.manager.createEventTask")
  );

export const updateManagerEventAPI = (eventId, data) =>
  request(
    `/events/${eventId}`,
    {
      method: "PUT",
      body: JSON.stringify(data),
    },
    i18n.t("apiErrors.manager.updateEvent")
  );

export const deleteManagerEventAPI = (eventId, params = {}) => {
  const query = new URLSearchParams();

  if (params.clan_id) query.set("clan_id", params.clan_id);

  const suffix = query.toString() ? `?${query.toString()}` : "";

  return request(
    `/events/${eventId}${suffix}`,
    {
      method: "DELETE",
    },
    i18n.t("apiErrors.manager.deleteEvent")
  );
};
export const getPendingMemories = () =>
  request("/pending-memories", {}, i18n.t("apiErrors.manager.loadPendingMemories"));

export const approveMemoryAPI = (id) =>
  request(
    `/approve-memory/${id}`,
    { method: "POST" },
    i18n.t("apiErrors.manager.approveMemory")
  );

export const rejectMemoryAPI = (id, reason) =>
  request(
    `/reject-memory/${id}`,
    {
      method: "POST",
      body: JSON.stringify({ reason }),
    },
    i18n.t("apiErrors.manager.rejectMemory")
  );



// Gợi ý người trùng lặp (chỉ đọc) và đánh dấu "không trùng"; không có thao tác gộp.
export const getDuplicateCandidates = ({ limit = 20, offset = 0 } = {}) =>
  request(`/tree/duplicates?limit=${encodeURIComponent(limit)}&offset=${encodeURIComponent(offset)}`, {}, i18n.t("apiErrors.manager.loadDuplicates"));

export const dismissDuplicatePair = (personAId, personBId) =>
  request("/tree/duplicates/dismiss", {
    method: "POST",
    body: JSON.stringify({ person_a_id: personAId, person_b_id: personBId }),
  }, i18n.t("apiErrors.manager.dismissDuplicate"));

// Dùng chung với features/tree/api.js (API cây gia phả tách khỏi file này ở E7.3).
export { request as managerRequest, requestWithHistoricalConfirmation as managerRequestWithConfirmation, BASE_URL as MANAGER_BASE_URL };
