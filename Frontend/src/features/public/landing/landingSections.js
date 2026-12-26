// Sáu mục đầu giữ nguyên thứ tự (dùng cho thứ tự mặc định trên trang chủ); các mục sau là phần còn lại của trang công khai.
export const LANDING_KEYS = [
  "hero", "about", "features", "stats", "news", "guide",
  "demo", "benefits", "benefits_why", "news_latest", "news_categories", "news_subscribe",
  "guide_videos", "faq", "footer", "footer_contact", "footer_links", "footer_social",
];
// Nhóm hiển thị ở trang admin (tab theo trang).
export const LANDING_GROUPS = [
  { id: "home", keys: ["hero", "about", "features", "demo", "stats"] },
  { id: "benefitsPage", keys: ["benefits", "benefits_why"] },
  { id: "newsPage", keys: ["news", "news_latest", "news_categories", "news_subscribe"] },
  { id: "guidePage", keys: ["guide", "guide_videos", "faq"] },
  { id: "footerGroup", keys: ["footer", "footer_contact", "footer_links", "footer_social"] },
];
export const HOME_KEYS = ["hero", "about", "features", "stats"];
const DEFAULT_STEP = 10;

export function sectionOf(content, key) {
  return content && content.sections && content.sections[key] ? content.sections[key] : null;
}

// Chỉ ẩn khi admin đã tắt hiển thị; chưa có dữ liệu thì luôn hiện.
export function isSectionVisible(content, key) {
  const section = sectionOf(content, key);
  return !section || section.visible !== false;
}

// Thứ tự hiển thị: mục đã có dòng dùng sort_order của admin, mục chưa có dùng thứ tự mặc định (10, 20, ...).
export function orderSections(content, keys) {
  const weight = (key) => {
    const section = sectionOf(content, key);
    if (section && Number.isFinite(Number(section.sort_order))) return Number(section.sort_order);
    return (LANDING_KEYS.indexOf(key) + 1) * DEFAULT_STEP;
  };
  return keys
    .map((key, index) => ({ key, index, weight: weight(key) }))
    .sort((a, b) => a.weight - b.weight || a.index - b.index)
    .map((entry) => entry.key);
}

export function pickText(dbValue, fallback) {
  return typeof dbValue === "string" && dbValue.trim() !== "" ? dbValue : fallback;
}

// Gộp chữ cấp mục: trường nào DB trống thì lấy mặc định.
export function mergeSectionText(section, defaults = {}) {
  return {
    tag: pickText(section?.tag, defaults.tag ?? ""),
    title: pickText(section?.title, defaults.title ?? ""),
    body: pickText(section?.body, defaults.body ?? ""),
    quote: pickText(section?.quote, defaults.quote ?? ""),
    image_url: pickText(section?.image_url, defaults.image_url ?? ""),
  };
}

// Danh sách: DB chỉ thay thế khi admin đã tùy chỉnh (items_custom), kể cả danh sách rỗng.
export function mergeItems(section, defaultItems = []) {
  if (section && section.items_custom && Array.isArray(section.items)) return section.items;
  return defaultItems;
}

// "A\n\nB" -> ["A", "B"] (mỗi dòng không rỗng là một đoạn).
export function paragraphsOf(text) {
  return String(text || "")
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function linesOf(text) {
  return String(text || "").split("\n");
}

// Phòng thủ phía giao diện (server đã chặn): chỉ http(s) hoặc đường dẫn nội bộ "/...".
export function isSafeLink(url) {
  return typeof url === "string" && /^(https?:\/\/[^\s<>"']+|\/(?!\/)[^\s<>"']*)$/i.test(url.trim());
}

export function isExternalLink(url) {
  return /^https?:\/\//i.test(String(url || ""));
}

export function itemKey(item, index) {
  return item && item.id != null ? `db-${item.id}` : `d-${index}`;
}
