import { getStoredUser } from "./auth.js";

// Tài khoản quản trị thường không thuộc dòng họ nào nên các trang theo dòng họ của tài khoản bị máy chủ từ chối (400) ngay lúc tải.
export function isAdminWithoutClan(loadError, user = getStoredUser()) {
  const isAdmin = Number(user?.role_id) === 1 || user?.role_name === "admin";
  return isAdmin && Number(loadError?.status) === 400;
}
