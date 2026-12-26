import { formatDateTimeVN } from "../../../shared/utils/dateFormat.js";

export const emptyPostForm = {
  type: "story",
  description: "",
  content: "",
  image_url: "",
  media_type: "",
};

export function formatDate(value, t) {
  if (!value) return t("posts.card.notUpdated");
  return formatDateTimeVN(value);
}

export function getAuthorName(post, t) {
  return post?.author_name || post?.created_by_name || post?.email || t("posts.card.clanMember");
}

export function isVideoMedia(value, explicitType = "") {
  const type = String(explicitType || "").toLowerCase();
  const url = String(value || "").toLowerCase();
  return type.startsWith("video/") || /[?&]media=video(?:&|$)/.test(url) || /\.(mp4|webm|mov|m4v)(\?|#|$)/.test(url);
}

export function postCardText(post, t) {
  const title = String(post.description || "").trim();
  const body = String(post.content || "").trim();
  // Nội dung trùng tiêu đề (bài chỉ có tiêu đề) thì không lặp lại.
  const text = body && body !== title ? body : title ? "" : t("posts.card.imagePost");
  return { title, text };
}

export function uploadedPostMedia(url, result = {}) {
  const mimeType = String(result.mimeType || result.mime_type || "");
  const mediaUrl = mimeType.startsWith("video/") && url && !/[?&]media=video\b/.test(url)
    ? `${url}${url.includes("?") ? "&" : "?"}media=video`
    : url;
  return { mediaUrl, mimeType };
}

export function preparePost(form, t) {
  const description = form.description.trim();
  const content = form.content.trim();
  const imageUrl = form.image_url.trim();
  const postType = form.type === "media" ? "media" : "story";

  if (!description) {
    return { error: t("posts.messages.titleRequired") };
  }
  if (postType === "media" && !imageUrl) {
    return { error: t("posts.messages.mediaRequired") };
  }
  if (postType === "story" && !content) {
    return { error: t("posts.messages.contentRequired") };
  }

  return { description, content, imageUrl, postType };
}

// Form vẫn đang giữ đúng bài đã gửi (người dùng chưa gõ bài khác).
export function isSamePost(current, sent) {
  return ["description", "content", "image_url"].every((field) => current[field] === sent[field]);
}

export function postFormForType(current, type) {
  return {
    ...current,
    type: type === "media" ? "media" : "story",
    image_url: type === "media" ? current.image_url : "",
    media_type: type === "media" ? current.media_type : "",
  };
}
