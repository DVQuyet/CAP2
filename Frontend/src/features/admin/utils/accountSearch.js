// Hàm thuần cho trang quản lý tài khoản (MembersPage) để test không cần render.
import { normalizeSearchText } from "../../../shared/utils/searchText.js";

export const accountName = (a, t) =>
  a.display_name ||
  [a.surname, a.middle_name, a.first_name].filter(Boolean).join(" ").trim() ||
  a.email ||
  t("admin.accounts.messages.defaultAccountName");

// Khớp ô tìm kiếm với tên, email hoặc tên dòng họ; gõ không dấu vẫn ra ("dinh" khớp "Đinh").
export const accountMatchesSearch = (a, q, t) => {
  const key = normalizeSearchText(q);
  return !key || [accountName(a, t), a.email, a.clan_name].some((text) => normalizeSearchText(text).includes(key));
};
