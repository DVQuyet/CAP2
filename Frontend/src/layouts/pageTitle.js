// Tiêu đề thẻ trình duyệt theo mục menu đang mở. Hàm thuần: nhận menu của layout (portalMenus.js) và đường dẫn.

function trimTrailingSlash(pathname) {
  const path = String(pathname || "");
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

function itemMatches(item, pathname) {
  if (!item?.path) return false;
  if (pathname === item.path) return true;
  return !item.end && pathname.startsWith(`${item.path}/`);
}

// Trả labelKey của mục khớp nhất: mục end chỉ khớp đúng đường dẫn, mục khác khớp cả trang con;
// nhiều mục khớp thì lấy đường dẫn dài nhất; không khớp trả null.
export function pageTitleKey(menu, pathname) {
  const current = trimTrailingSlash(pathname);
  let best = null;
  for (const group of menu || []) {
    for (const item of group.items || []) {
      if (itemMatches(item, current) && (!best || item.path.length > best.path.length)) best = item;
    }
  }
  return best ? best.labelKey : null;
}

export function buildDocumentTitle(pageLabel, appName) {
  const label = String(pageLabel || "").trim();
  return label ? `${label} – ${appName}` : appName;
}
