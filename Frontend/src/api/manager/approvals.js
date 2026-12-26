import i18n from "../../i18n/i18n";
import { asArray, request } from "./request.js";
import { reviewOptions } from "./reviewDecision.js";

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

export const approvePostAPI = (id, reviewVersion) =>
  request(
    `/approve-post/${id}`,
    reviewOptions(reviewVersion),
    i18n.t("apiErrors.manager.approvePost")
  );

export const rejectPostAPI = (id, reason, reviewVersion) =>
  request(
    `/reject-post/${id}`,
    reviewOptions(reviewVersion, reason),
    i18n.t("apiErrors.manager.rejectPost")
  );

export const getPendingProfileUpdates = () =>
  request("/pending-profiles", {}, i18n.t("apiErrors.manager.loadPendingProfiles"));

export const approveProfileUpdateAPI = (id, reviewVersion) =>
  request(
    `/approve-profile/${id}`,
    reviewOptions(reviewVersion),
    i18n.t("apiErrors.manager.approveProfile")
  );

export const rejectProfileUpdateAPI = (id, reason, reviewVersion) =>
  request(
    `/reject-profile/${id}`,
    reviewOptions(reviewVersion, reason),
    i18n.t("apiErrors.manager.rejectProfile")
  );

export const getPendingMemories = () =>
  request("/pending-memories", {}, i18n.t("apiErrors.manager.loadPendingMemories"));

// Chỉ số tệp và dung lượng kỷ niệm riêng tư của từng thành viên; không có nội dung.
export const getPrivateMemoryUsage = () =>
  request("/memories/private-usage", {}, i18n.t("apiErrors.manager.loadPrivateMemoryUsage"));

export const approveMemoryAPI = (id, reviewVersion) =>
  request(
    `/approve-memory/${id}`,
    reviewOptions(reviewVersion),
    i18n.t("apiErrors.manager.approveMemory")
  );

export const rejectMemoryAPI = (id, reason, reviewVersion) =>
  request(
    `/reject-memory/${id}`,
    reviewOptions(reviewVersion, reason),
    i18n.t("apiErrors.manager.rejectMemory")
  );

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
