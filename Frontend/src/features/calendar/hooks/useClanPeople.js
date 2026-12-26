import { useCallback } from "react";
import { getManagerTree } from "../../../api/managerService";
import { getMemberDashboard } from "../../../api/memberService";
import useAsyncData from "../../../shared/hooks/useAsyncData.js";

const NO_PEOPLE = [];

// Người trong gia phả để gắn vào lịch. Cùng API với trang cây của từng vai trò; chỉ tải khi mở form (`enabled`).
export default function useClanPeople({ enabled, asManager, clanId }) {
  const load = useCallback(async () => {
    const data = await (asManager ? getManagerTree(clanId) : getMemberDashboard());
    return Array.isArray(data?.treeMembers) ? data.treeMembers : NO_PEOPLE;
  }, [asManager, clanId]);
  return useAsyncData(load, { initialData: NO_PEOPLE, enabled });
}
