// Đọc danh sách biểu tượng từ chính địa chỉ font trong index.html (dev/icon-font.mjs sinh ra) để không có hai bản danh sách.
const ICON_NAMES = /&icon_names=([^&]*)/;

export const fullIconFontUrl = (href) => href.replace(ICON_NAMES, "");

// Biểu tượng trong nội dung trang giới thiệu mà font rút gọn không có.
export function missingIcons(content, href) {
  const names = href.match(ICON_NAMES)?.[1];
  if (!names || !content?.sections) return [];
  const loaded = new Set(decodeURIComponent(names).split(","));
  const skip = new Set(["footer_social"]); // tên mạng xã hội, được đổi sang biểu tượng có sẵn khi vẽ
  return Object.entries(content.sections)
    .filter(([key]) => !skip.has(key))
    .flatMap(([, section]) => (Array.isArray(section?.items) ? section.items : []))
    .map((item) => item?.icon)
    .filter((icon) => icon && !loaded.has(icon));
}
