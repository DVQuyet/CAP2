import { buildApiUrl } from "../services/api";
import i18n from "../i18n/i18n";

const getAuthHeaders = () => {
  const token = localStorage.getItem("auth_token") || localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

// Công khai: lỗi/không có dữ liệu -> null để trang chủ dùng nội dung i18n mặc định.
export async function fetchPublicLanding(lang) {
  try {
    const res = await fetch(buildApiUrl(`/api/public/landing?lang=${lang === "en" ? "en" : "vi"}`));
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    return data && data.content ? data.content : null;
  } catch {
    return null;
  }
}

// Chi tiết một bài tin: {status:'ok', item} | {status:'notfound'} | {status:'error'} (không ném lỗi).
export async function fetchPublicNewsItem(id, lang) {
  try {
    const res = await fetch(buildApiUrl(`/api/public/landing/news/${encodeURIComponent(id)}?lang=${lang === "en" ? "en" : "vi"}`));
    if (res.status === 404 || res.status === 400) return { status: "notfound" };
    if (!res.ok) return { status: "error" };
    const data = await res.json().catch(() => null);
    return data && data.item ? { status: "ok", item: data.item } : { status: "error" };
  } catch {
    return { status: "error" };
  }
}

async function adminRequest(method, path, body, fallbackMessage) {
  const res = await fetch(buildApiUrl(`/api/admin/landing${path}`), {
    method,
    headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...getAuthHeaders() },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.message || fallbackMessage), { status: res.status });
  return data;
}

export const getAdminLanding = () => adminRequest("GET", "", undefined, i18n.t("apiErrors.landing.load"));
export const updateLandingSection = (key, body) => adminRequest("PUT", `/sections/${key}`, body, i18n.t("apiErrors.landing.save"));
export const reorderLandingSections = (keys) => adminRequest("PUT", "/sections/order", { keys }, i18n.t("apiErrors.landing.reorder"));
export const resetLandingSection = (key) => adminRequest("DELETE", `/sections/${key}`, undefined, i18n.t("apiErrors.landing.reset"));
export const createLandingItem = (key, body) => adminRequest("POST", `/sections/${key}/items`, body, i18n.t("apiErrors.landing.create"));
export const updateLandingItem = (id, body) => adminRequest("PUT", `/items/${id}`, body, i18n.t("apiErrors.landing.save"));
export const deleteLandingItem = (id) => adminRequest("DELETE", `/items/${id}`, undefined, i18n.t("apiErrors.landing.delete"));
export const reorderLandingItems = (key, ids) => adminRequest("PUT", `/sections/${key}/items/order`, { ids }, i18n.t("apiErrors.landing.reorder"));
export const seedLanding = (body) => adminRequest("POST", "/seed", body, i18n.t("apiErrors.landing.seed"));
