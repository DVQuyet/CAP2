import { buildApiUrl } from "../services/api";
import { mediaUrlFromId } from "../shared/utils/media";
import { getTreeEditKeyHeader } from "../services/treeEditSession";
import i18n from "../i18n/i18n";

const BASE_URL = "/api/member";

const getAuthHeaders = () => {
  const token = localStorage.getItem("auth_token") || localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const parseResponse = async (res, fallbackMessage) => {
  const text = await res.text();
  let result;
  try {
    result = text ? JSON.parse(text) : {};
  } catch {
    result = {};
  }

  if (!res.ok) {
    const serverMessage = typeof result.message === "string" ? result.message : "";
    const hasBrokenEncoding = /Ã|Ä|Æ|áº|á»|â€|â€œ|â€|â€¦/.test(serverMessage);
    const error = new Error(!hasBrokenEncoding && serverMessage ? serverMessage : fallbackMessage);
    error.status = res.status;
    error.data = result;
    throw error;
  }

  return result;
};

const requestJson = async (path, options, fallbackMessage) => {
  try {
    const res = await fetch(buildApiUrl(`${BASE_URL}${path}`), options);
    return parseResponse(res, fallbackMessage);
  } catch (error) {
    if (error.status) throw error;
    throw new Error(error?.message || fallbackMessage, { cause: error });
  }
};

export const getMemberDashboard = async () =>
  requestJson(
    "/dashboard",
    {
      // Kèm khóa sửa tạm (nếu có) để server trả thông tin liên hệ của những người được phép sửa.
      headers: { ...getAuthHeaders(), ...getTreeEditKeyHeader() },
    },
    i18n.t("apiErrors.member.loadDashboard"),
  );

export const verifyTreeEditSession = async (key, options = {}) =>
  requestJson(
    "/tree-edit-session",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },
      body: JSON.stringify({ key, activate: options.activate !== false }),
    },
    i18n.t("apiErrors.member.verifyEditKey"),
  );

export const updateMemberProfile = async (payload) =>
  requestJson(
    "/profile",
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },
      body: JSON.stringify(payload),
    },
    i18n.t("apiErrors.member.updateInfo"),
  );

export const changeMemberPassword = async (payload) =>
  requestJson(
    "/password",
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },
      body: JSON.stringify(payload),
    },
    i18n.t("apiErrors.member.changePassword"),
  );

export const getMemberChat = async () =>
  requestJson(
    "/chat",
    {
      headers: getAuthHeaders(),
    },
    i18n.t("apiErrors.member.loadChat"),
  );

export const sendMemberChat = async (message) =>
  requestJson(
    "/chat",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },
      body: JSON.stringify({ message }),
    },
    i18n.t("apiErrors.member.sendMessage"),
  );

export const createMemberReminder = async (payload) =>
  requestJson(
    "/reminders",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },
      body: JSON.stringify(payload),
    },
    i18n.t("apiErrors.member.createReminder"),
  );

export const getMemberTasks = async () =>
  requestJson(
    "/tasks",
    {
      headers: getAuthHeaders(),
    },
    i18n.t("apiErrors.member.loadTasks"),
  );

export const getMemberEvents = async (params = {}) =>
  requestJson(
    `/events${params.limit || params.beforeId ? `?${new URLSearchParams({
      ...(params.limit ? { limit: String(params.limit) } : {}),
      ...(params.beforeId ? { before_id: String(params.beforeId) } : {}),
    })}` : ""}`,
    {
      headers: getAuthHeaders(),
    },
    i18n.t("apiErrors.member.loadEvents"),
  );

export const updateMemberTaskStatus = async (taskId, status) =>
  requestJson(
    `/tasks/${taskId}/status`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },
      body: JSON.stringify({ status }),
    },
    i18n.t("apiErrors.member.updateTaskStatus"),
  );

export const proposeProfileUpdate = async (payload) =>
  requestJson(
    "/content/profile",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },
      body: JSON.stringify(payload),
    },
    i18n.t("apiErrors.member.submitProfile"),
  );

export const submitMaterial = async (payload) =>
  requestJson(
    "/content/post",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },
      body: JSON.stringify(payload),
    },
    i18n.t("apiErrors.member.submitContribution"),
  );

export const getGeneralPosts = async ({ beforeId, limit } = {}) => {
  const params = new URLSearchParams();
  if (limit) params.set("limit", String(limit));
  if (beforeId) params.set("before_id", String(beforeId));
  const query = params.toString();
  return requestGeneralPosts(query ? `/posts/general?${query}` : "/posts/general");
};

const requestGeneralPosts = (path) =>
  requestJson(
    path,
    {
      headers: getAuthHeaders(),
    },
    i18n.t("apiErrors.member.loadPosts"),
  );

export const getPostComments = async (postId) =>
  requestJson(
    `/posts/${postId}/comments`,
    {
      headers: getAuthHeaders(),
    },
    i18n.t("apiErrors.member.loadComments"),
  );

export const addPostComment = async (postId, payload) =>
  requestJson(
    `/posts/${postId}/comments`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },
      body: JSON.stringify(payload),
    },
    i18n.t("apiErrors.member.addComment"),
  );

export const togglePostLike = async (postId) =>
  requestJson(
    `/posts/${postId}/like`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },
    },
    i18n.t("apiErrors.member.toggleLike"),
  );

export const deletePost = async (postId) =>
  requestJson(
    `/posts/${postId}`,
    { method: "DELETE", headers: getAuthHeaders() },
    i18n.t("apiErrors.member.deletePost"),
  );

export const updatePost = async (postId, payload) =>
  requestJson(
    `/posts/${postId}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify(payload),
    },
    i18n.t("apiErrors.member.updatePost"),
  );

export const deleteMemory = async (memoryId) =>
  requestJson(
    `/memories/${memoryId}`,
    { method: "DELETE", headers: getAuthHeaders() },
    i18n.t("apiErrors.member.deleteMemory"),
  );

export const updateMemory = async (memoryId, payload) =>
  requestJson(
    `/memories/${memoryId}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify(payload),
    },
    i18n.t("apiErrors.member.updateMemory"),
  );

export const getMySubmissions = async () =>
  requestJson(
    "/submissions",
    {
      headers: getAuthHeaders(),
    },
    i18n.t("apiErrors.member.loadContributions"),
  );

export const uploadImage = async (file, options = {}) => {
  const formData = new FormData();
  formData.append("image", file);
  if (options.usageType || options.usage_type) {
    formData.append("usage_type", options.usageType || options.usage_type);
  }

  const res = await fetch(buildApiUrl("/api/upload"), {
    method: "POST",
    headers: getAuthHeaders(),
    body: formData,
  });
  const result = await parseResponse(res, i18n.t("apiErrors.member.uploadImage"));

  const mediaId = result.mediaId || result.media_id || null;
  const imageUrl = result.url || result.imageUrl || (mediaId ? mediaUrlFromId(mediaId) : "");
  return {
    ...result,
    mediaId,
    media_id: mediaId,
    imageUrl,
    url: imageUrl,
  };
};

export const getFundOverview = async () =>
  requestJson(
    "/fund/overview",
    {
      headers: getAuthHeaders(),
    },
    i18n.t("apiErrors.member.loadFundOverview"),
  );

export const getFundTransactions = async () =>
  requestJson(
    "/fund/transactions",
    {
      headers: getAuthHeaders(),
    },
    i18n.t("apiErrors.member.loadFundTransactions"),
  );

export const submitFundContribution = async (payload) =>
  requestJson(
    "/fund/contribute",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },
      body: JSON.stringify(payload),
    },
    i18n.t("apiErrors.member.notifyContribution"),
  );
