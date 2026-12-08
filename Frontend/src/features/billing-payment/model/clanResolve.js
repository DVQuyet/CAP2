// Đọc clan từ các dạng phản hồi khác nhau của API (hàm thuần).
export function resolveClanIdFromResponse(...responses) {
  for (const response of responses) {
    const clanId =
      response?.clan?.id ||
      response?.data?.clan?.id ||
      response?.clan_id ||
      response?.clanId ||
      response?.data?.clan_id ||
      response?.data?.clanId ||
      response?.stats?.clan_id ||
      response?.stats?.clanId;

    if (clanId) return clanId;

    const firstPersonClanId =
      response?.people?.[0]?.clan_id ||
      response?.data?.people?.[0]?.clan_id ||
      response?.tree?.people?.[0]?.clan_id;

    if (firstPersonClanId) return firstPersonClanId;
  }

  return null;
}

export function normalizeClansResponse(response) {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.clans)) return response.clans;
  if (Array.isArray(response?.data?.clans)) return response.data.clans;
  return [];
}
