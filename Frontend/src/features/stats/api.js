import { apiRequest } from "../../services/api";

// Số liệu gộp của dòng họ. clanId chỉ có tác dụng với admin; vai trò khác máy chủ luôn dùng dòng họ của tài khoản.
export const fetchClanStats = (clanId) =>
  apiRequest(`/api/member/clan-stats${clanId ? `?clan_id=${encodeURIComponent(clanId)}` : ""}`);
