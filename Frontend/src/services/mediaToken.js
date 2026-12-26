import { buildApiUrl } from "./api";
import { getAuthToken, getMediaToken, setMediaToken } from "../shared/utils/auth";
import { createMediaTokenLoader } from "../shared/utils/mediaTokenLoader";

export function needsMediaToken() {
  return Boolean(getAuthToken()) && !getMediaToken();
}

// Lấy token media (dùng trên URL ảnh/ghi âm) nếu đã đăng nhập mà chưa có. Không bao giờ ném lỗi.
// Token cũ được xóa khi đăng xuất hoặc đổi token đăng nhập (shared/utils/auth.js).
export const ensureMediaToken = createMediaTokenLoader({
  getSession: getAuthToken,
  getToken: getMediaToken,
  setToken: setMediaToken,
  request: async (session, signal) => {
    const response = await fetch(buildApiUrl("/api/auth/media-token"), { headers: { Authorization: `Bearer ${session}` }, signal });
    const data = await response.json().catch(() => ({}));
    return response.ok ? data.media_token : null;
  },
});
