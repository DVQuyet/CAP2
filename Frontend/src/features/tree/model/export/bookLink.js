// Liên kết từ hộp xuất cây sang trang Sổ gia phả, mang theo nhánh đang chọn. Hàm thuần.
// Sổ lọc nhánh theo "gốc + con cháu + vợ/chồng", nên chỉ gửi người đang chọn khi phạm vi xuất có con cháu của người đó;
// phạm vi chỉ có tổ tiên không ứng với nhánh nào của Sổ. Trang Sổ tự bỏ qua id không dùng được (người không có con).
import { EXPORT_SCOPE } from "./scope.js";

export const BOOK_PATHS = { member: "/user/genealogy-book", manager: "/manager/genealogy-book" };
const BRANCH_SCOPES = [EXPORT_SCOPE.DESCENDANTS, EXPORT_SCOPE.BOTH];

export function bookLinkFor(role, { scope, personId } = {}) {
  const path = Object.hasOwn(BOOK_PATHS, role) ? BOOK_PATHS[role] : undefined;
  const id = Number(personId);
  if (!path || !BRANCH_SCOPES.includes(scope) || !Number.isSafeInteger(id) || id <= 0) return path;
  return `${path}?root_id=${id}`;
}
