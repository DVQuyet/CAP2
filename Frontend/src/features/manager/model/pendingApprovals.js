import { fullName } from "../utils/managerData.js";

export const isVideoUrl = (value = "") =>
  /[?&]media=video(?:&|$)/i.test(String(value)) ||
  /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(String(value));

export const safeText = (value, fallback = "") => {
  if (value === null || value === undefined || value === "") return fallback;
  return value;
};

export const isImageDataUrl = (value) =>
  typeof value === "string" && value.startsWith("data:image/");

export const isImageUrl = (value) =>
  typeof value === "string" &&
  (
    value.startsWith("http") ||
    value.startsWith("/api/media/") ||
    value.startsWith("data:image/") ||
    /\.(png|jpg|jpeg|gif|webp|avif)(\?|#|$)/i.test(value)
  );

export const truncateText = (value, max = 160) => {
  const text = String(value || "");
  return text.length > max ? `${text.slice(0, max)}...` : text;
};

const normalizeText = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

export function filterPendingUsers(pendingUsers, search) {
  const q = normalizeText(search);

  return pendingUsers.filter((user) => {
    if (!q) return true;

    return [fullName(user), user.email, user.phone, user.hometown, user.birth_date]
      .filter(Boolean)
      .some((value) => normalizeText(value).includes(q));
  });
}

export function filterPendingPosts(pendingPosts, search) {
  const q = normalizeText(search);

  return pendingPosts.filter((post) => {
    if (!q) return true;

    return [
      post.author_name,
      post.author_email,
      post.description,
      post.content,
      post.image_url,
      post.created_at,
    ]
      .filter(Boolean)
      .some((value) => normalizeText(value).includes(q));
  });
}

export function filterPendingProfiles(pendingProfiles, search) {
  const q = normalizeText(search);

  return pendingProfiles.filter((profile) => {
    if (!q) return true;

    return [
      fullName(profile),
      profile.pending_bio,
      profile.email,
      profile.person_id,
    ]
      .filter(Boolean)
      .some((value) => normalizeText(value).includes(q));
  });
}

export function filterPendingMemories(pendingMemories, search) {
  const q = normalizeText(search);

  return pendingMemories.filter((memory) => {
    if (!q) return true;

    return [
      memory.title,
      memory.author_name,
      memory.content,
      memory.original_filename,
      memory.media_url,
      memory.created_at,
    ]
      .filter(Boolean)
      .some((value) => normalizeText(value).includes(q));
  });
}

export function pendingTabs({ pendingUsers, pendingPosts, pendingProfiles, pendingMemories }, t) {
  return [
    {
      key: "users",
      label: t("manager.pending.tabs.users"),
      shortLabel: t("manager.pending.tabs.usersShort"),
      icon: "person_add",
      count: pendingUsers.length,
    },
    {
      key: "posts",
      label: t("manager.pending.tabs.posts"),
      shortLabel: t("manager.pending.tabs.posts"),
      icon: "article",
      count: pendingPosts.length,
    },
    {
      key: "profiles",
      label: t("manager.pending.tabs.profiles"),
      shortLabel: t("manager.pending.tabs.profiles"),
      icon: "badge",
      count: pendingProfiles.length,
    },
    {
      key: "memories",
      label: t("manager.pending.tabs.memories"),
      shortLabel: t("manager.pending.tabs.memories"),
      icon: "collections_bookmark",
      count: pendingMemories.length,
    },
  ];
}

export function pendingSummary({ pendingUsers, pendingPosts, pendingProfiles, pendingMemories }, t) {
  const totalPending =
    pendingUsers.length +
    pendingPosts.length +
    pendingProfiles.length +
    pendingMemories.length;

  return [
    {
      icon: "pending_actions",
      label: t("manager.pending.summary.total"),
      value: totalPending,
      tone: "gold",
    },
    {
      icon: "person_add",
      label: t("manager.pending.summary.users"),
      value: pendingUsers.length,
      tone: "red",
    },
    {
      icon: "article",
      label: t("manager.pending.summary.posts"),
      value: pendingPosts.length,
      tone: "green",
    },
    {
      icon: "collections_bookmark",
      label: t("manager.pending.summary.memories"),
      value: pendingMemories.length,
      tone: "slate",
    },
  ];
}
