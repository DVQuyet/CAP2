import { isSafeLink, sectionOf } from "./landingSections.js";

// ---- Đợt 12: video, bài tin, chân trang ----

export function isHttpsLink(url) {
  return typeof url === "string" && /^https:\/\/[^\s<>"']+$/i.test(url.trim());
}

const YOUTUBE_HOSTS = ["youtube.com", "www.youtube.com", "m.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"];
const VIMEO_HOSTS = ["vimeo.com", "www.vimeo.com", "player.vimeo.com"];
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

// Dựng nguồn nhúng an toàn từ link video do admin nhập. Chỉ https; chỉ YouTube/Vimeo (iframe với địa chỉ ta tự dựng)
// hoặc tệp .mp4 (thẻ video). Không bao giờ dùng nguyên link người nhập làm src của iframe. Không hợp lệ -> null.
export function buildVideoEmbed(input) {
  if (typeof input !== "string") return null;
  let url;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  const host = url.hostname.toLowerCase();

  let youtubeId = null;
  if (host === "youtu.be") {
    const m = /^\/([A-Za-z0-9_-]{11})\/?$/.exec(url.pathname);
    youtubeId = m ? m[1] : null;
  } else if (YOUTUBE_HOSTS.includes(host)) {
    if (url.pathname === "/watch") {
      youtubeId = url.searchParams.get("v");
    } else {
      const m = /^\/(?:embed|shorts)\/([A-Za-z0-9_-]{11})\/?$/.exec(url.pathname);
      youtubeId = m ? m[1] : null;
    }
  }
  if (youtubeId !== null || host === "youtu.be" || YOUTUBE_HOSTS.includes(host)) {
    return youtubeId && YOUTUBE_ID.test(youtubeId)
      ? { kind: "iframe", provider: "youtube", src: `https://www.youtube-nocookie.com/embed/${youtubeId}` }
      : null;
  }

  if (VIMEO_HOSTS.includes(host)) {
    const m = /^\/(?:video\/)?(\d{5,})\/?$/.exec(url.pathname);
    return m ? { kind: "iframe", provider: "vimeo", src: `https://player.vimeo.com/video/${m[1]}` } : null;
  }

  if (/\.mp4$/i.test(url.pathname)) return { kind: "video", provider: "mp4", src: url.toString() };
  return null;
}

// Mục tin tức đang hiển thị trong danh sách công khai theo id (null nếu mục ẩn/chưa tùy chỉnh/không có).
export function findNewsItem(content, id) {
  const section = sectionOf(content, "news");
  if (!section || section.visible === false || !section.items_custom || !Array.isArray(section.items)) return null;
  return section.items.find((item) => item && item.id != null && String(item.id) === String(id)) || null;
}

// Đích của nút "Đọc thêm": link do admin nhập (an toàn) ưu tiên; không có mà bài có nội dung chi tiết thì tới trang bài; còn lại rỗng.
export function newsItemHref(item) {
  if (!item) return "";
  if (isSafeLink(item.link_url)) return item.link_url.trim();
  if (item.has_content && item.id != null) return `/tin-tuc/${encodeURIComponent(item.id)}`;
  return "";
}

// Chân trang: gom link theo cột (meta = tên cột; trống = không tiêu đề), giữ thứ tự xuất hiện; bỏ mục thiếu tên/link không an toàn.
export function groupFooterLinks(items) {
  const groups = [];
  for (const item of Array.isArray(items) ? items : []) {
    if (!item || !item.title || !isSafeLink(item.link_url)) continue;
    const heading = (item.meta || "").trim();
    let group = groups.find((g) => g.heading === heading);
    if (!group) {
      group = { heading, links: [] };
      groups.push(group);
    }
    group.links.push(item);
  }
  return groups;
}

// Liên hệ: mail -> mailto:, call -> tel:, địa chỉ không có link. Giá trị không hợp lệ -> "".
export function contactHref(item) {
  const value = String((item && item.title) || "").trim();
  if (item && item.icon === "mail" && /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(value)) return `mailto:${value}`;
  if (item && item.icon === "call") {
    const digits = value.replace(/[^0-9+]/g, "");
    if (/^\+?[0-9]{6,15}$/.test(digits)) return `tel:${digits}`;
  }
  return "";
}

const SOCIAL_MATERIAL_ICON = {
  facebook: "thumb_up",
  youtube: "smart_display",
  tiktok: "music_note",
  zalo: "chat",
  instagram: "photo_camera",
  x: "alternate_email",
  linkedin: "work",
  telegram: "send",
};
export function socialIconName(icon) {
  return SOCIAL_MATERIAL_ICON[String(icon || "").toLowerCase()] || "public";
}

// Mạng xã hội hiển thị được: có tên (hoặc biểu tượng) và link https.
export function visibleSocialLinks(items) {
  return (Array.isArray(items) ? items : []).filter((item) => item && isHttpsLink(item.link_url));
}
