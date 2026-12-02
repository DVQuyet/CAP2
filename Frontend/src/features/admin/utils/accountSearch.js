// Hàm thuần cho trang quản lý tài khoản (MembersPage) để test không cần render.

export const accountName = (a, t) =>
  a.display_name ||
  [a.surname, a.middle_name, a.first_name].filter(Boolean).join(" ").trim() ||
  a.email ||
  t("admin.accounts.messages.defaultAccountName");

// Khớp ô tìm kiếm với tên, email hoặc tên dòng họ (q đã trim + lowercase).
export const accountMatchesSearch = (a, q, t) =>
  !q ||
  accountName(a, t).toLowerCase().includes(q) ||
  (a.email || "").toLowerCase().includes(q) ||
  (a.clan_name || "").toLowerCase().includes(q);
