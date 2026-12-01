import { useEffect, useState } from "react";
import { apiRequest } from "../../services/api";
import { getAuthToken } from "../utils/auth";

export default function useClanContentActor() {
  const [actor, setActor] = useState(null);
  useEffect(() => {
    const token = getAuthToken();
    if (!token) return undefined;
    const request = new AbortController();
    apiRequest("/api/member/profile", { signal: request.signal, headers: { Authorization: `Bearer ${token}` } }).then(({ profile, clan }) => {
      if (!request.signal.aborted) setActor({ accountId: profile?.account_id, roleId: profile?.role_id, clanId: clan?.clan_id });
    }).catch(() => {});
    return () => request.abort();
  }, []);
  return actor;
}
