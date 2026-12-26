function readJsonStorage(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function normalizeRole(roleName, roleId) {
  const normalized = String(roleName || "").trim().toLowerCase();

  if (
    normalized.includes("admin") ||
    normalized.includes("administrator") ||
    normalized.includes("quản trị") ||
    normalized.includes("quan tri")
  ) {
    return "admin";
  }

  if (
    normalized.includes("manager") ||
    normalized.includes("quản lý") ||
    normalized.includes("quan ly") ||
    normalized.includes("tộc trưởng") ||
    normalized.includes("toc truong")
  ) {
    return "manager";
  }

  if (
    normalized.includes("member") ||
    normalized.includes("thành viên") ||
    normalized.includes("thanh vien")
  ) {
    return "member";
  }

  if (Number(roleId) === 1) return "admin";
  if (Number(roleId) === 2) return "manager";
  if (Number(roleId) === 3) return "member";

  return normalized || "";
}

function getRoleFromToken() {
  try {
    const token = localStorage.getItem("token");
    if (!token) return "";

    const payload = JSON.parse(atob(token.split(".")[1]));

    return normalizeRole(
      payload?.role_name || payload?.roleName || payload?.role,
      payload?.role_id || payload?.roleId
    );
  } catch {
    return "";
  }
}

export function getCurrentUserRole() {
  const authUser = readJsonStorage("auth_user");
  const user = readJsonStorage("user");

  const source = authUser || user || {};

  const roleName =
    source.role_name ||
    source.roleName ||
    source.role ||
    source.user?.role_name ||
    source.user?.roleName ||
    source.user?.role;

  const roleId =
    source.role_id ||
    source.roleId ||
    source.user?.role_id ||
    source.user?.roleId;

  const roleFromStorage = normalizeRole(roleName, roleId);

  if (roleFromStorage) return roleFromStorage;

  return getRoleFromToken();
}
