// Quản trị có thể hỏi theo dòng họ đang xem. Gọi nền nên lỗi (mất mạng, máy chủ đang khởi động) trả null, không báo gì.
import { buildApiUrl } from "../../services/api";

export async function getTreeRevisionAPI(clanId) {
  try {
    const token = localStorage.getItem("auth_token");
    const query = clanId == null || clanId === "" ? "" : `?clan_id=${encodeURIComponent(clanId)}`;
    const response = await fetch(buildApiUrl(`/api/tree-revision${query}`), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store",
    });
    if (!response.ok) return null;
    return (await response.json())?.revision ?? null;
  } catch {
    return null;
  }
}
