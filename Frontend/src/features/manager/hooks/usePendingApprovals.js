import { useEffect, useMemo, useState } from "react";
import {
  approvePostAPI,
  approveMemoryAPI,
  approveProfileUpdateAPI,
  approveUserAPI,
  getPendingReviewData,
  rejectPostAPI,
  rejectMemoryAPI,
  rejectProfileUpdateAPI,
  rejectUserAPI,
} from "../../../api/managerService";
import { isContentChanged } from "../../../api/manager/reviewDecision.js";
import useAsyncData from "../../../shared/hooks/useAsyncData";
import { onSocketEvent } from "../../../services/socket";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import {
  filterPendingUsers, filterPendingPosts, filterPendingProfiles, filterPendingMemories,
} from "../model/pendingApprovals.js";

const EMPTY_PENDING = { pendingUsers: [], pendingPosts: [], pendingProfiles: [], pendingMemories: [] };

async function fetchPending() {
  const data = await getPendingReviewData();
  return {
    pendingUsers: data.pendingUsers || [],
    pendingPosts: data.pendingPosts || [],
    pendingProfiles: data.pendingProfiles || [],
    pendingMemories: data.pendingMemories || [],
  };
}

export default function usePendingApprovals(t) {
  const { data: pending, loading, error: loadError, reload: loadPending } = useAsyncData(fetchPending, {
    initialData: EMPTY_PENDING,
  });
  const [actingId, setActingId] = useState("");
  const [message, setMessage] = useState("");
  const [actionError, setError] = useState("");
  const error = actionError || (loadError ? friendlyErrorMessage(loadError, t) : "");

  useEffect(() => onSocketEvent("pending_approval_changed", loadPending), [loadPending]);

  const runAction = async (action, successMessage, id = "") => {
    setMessage("");
    setError("");
    setActingId(id);

    try {
      await action();
      setMessage(successMessage);
      await loadPending();
    } catch (err) {
      if (isContentChanged(err)) {
        setMessage(t("feedback.contentChanged"));
        loadPending();
      } else {
        setError(friendlyErrorMessage(err, t));
      }
    } finally {
      setActingId("");
    }
  };

  return {
    pending, loading, loadPending, actingId, message, error,
    ...pendingActions(runAction, t),
  };
}

function pendingActions(runAction, t) {
  const rejectPost = ({ post_id: id, review_version }) => {
    const reason = window.prompt(t("manager.pending.prompts.rejectPost"), t("manager.pending.prompts.unsuitableContent"));
    if (reason === null) return;
    runAction(() => rejectPostAPI(id, reason, review_version), t("manager.pending.messages.postRejected"), `post-${id}`);
  };

  const rejectProfile = ({ person_id: id, review_version }) => {
    const reason = window.prompt(t("manager.pending.prompts.rejectProfile"), t("manager.pending.prompts.insufficientInfo"));
    if (reason === null) return;
    runAction(() => rejectProfileUpdateAPI(id, reason, review_version), t("manager.pending.messages.profileRejected"), `profile-${id}`);
  };

  const rejectMemory = ({ id, review_version }) => {
    const reason = window.prompt(t("manager.pending.prompts.rejectMemory"), t("manager.pending.prompts.unsuitableContent"));
    if (reason === null) return;
    runAction(() => rejectMemoryAPI(id, reason, review_version), t("manager.pending.messages.memoryRejected"), `memory-${id}`);
  };

  const approveUser = (user) =>
    runAction(
      () => approveUserAPI(user.account_id),
      t("manager.pending.messages.userApproved"),
      `user-${user.account_id}`
    );

  const rejectUser = (user) =>
    runAction(
      () => rejectUserAPI(user.account_id),
      t("manager.pending.messages.userRejected"),
      `user-${user.account_id}`
    );

  const approvePost = (post) =>
    runAction(
      () => approvePostAPI(post.post_id, post.review_version),
      t("manager.pending.messages.postApproved"),
      `post-${post.post_id}`
    );

  const approveProfile = (profile) =>
    runAction(
      () => approveProfileUpdateAPI(profile.person_id, profile.review_version),
      t("manager.pending.messages.profileApproved"),
      `profile-${profile.person_id}`
    );

  const approveMemory = (memory) =>
    runAction(
      () => approveMemoryAPI(memory.id, memory.review_version),
      t("manager.pending.messages.memoryApproved"),
      `memory-${memory.id}`
    );

  return {
    approveUser, rejectUser, approvePost, rejectPost,
    approveProfile, rejectProfile, approveMemory, rejectMemory,
  };
}

export function usePendingFilters(pending, search, activeTab) {
  const { pendingUsers, pendingPosts, pendingProfiles, pendingMemories } = pending;
  const filteredUsers = useMemo(() => filterPendingUsers(pendingUsers, search), [pendingUsers, search]);
  const filteredPosts = useMemo(() => filterPendingPosts(pendingPosts, search), [pendingPosts, search]);
  const filteredProfiles = useMemo(() => filterPendingProfiles(pendingProfiles, search), [pendingProfiles, search]);
  const filteredMemories = useMemo(() => filterPendingMemories(pendingMemories, search), [pendingMemories, search]);

  const activeCount = {
    users: filteredUsers.length,
    posts: filteredPosts.length,
    profiles: filteredProfiles.length,
    memories: filteredMemories.length,
  }[activeTab];

  return { filteredUsers, filteredPosts, filteredProfiles, filteredMemories, activeCount };
}
