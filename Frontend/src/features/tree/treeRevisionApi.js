// Hỏi số phiên bản cây của dòng họ mình. Gọi nền nên lỗi (mất mạng, máy chủ đang khởi động) trả null, không báo gì.
import { buildApiUrl } from "../../services/api";

export async function getTreeRevisionAPI() {
  try {
    const token = localStorage.getItem("auth_token");
    const response = await fetch(buildApiUrl("/api/tree-revision"), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store",
    });
    if (!response.ok) return null;
    const data = await response.json();
    return data?.revision ?? null;
  } catch {
    return null;
  }
}
