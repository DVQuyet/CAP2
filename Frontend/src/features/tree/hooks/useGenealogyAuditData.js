import { useCallback } from "react";
import useAsyncData from "../../../shared/hooks/useAsyncData";
import { auditFamilyTreeAPI, getGenealogyPolicyAPI, listRelationOverridesAPI } from "../api";
import { useStableCallback } from "./useStableCallback.js";

// Dữ liệu hộp thoại kiểm tra cây: kết quả kiểm tra, lịch sử xác nhận, quy tắc dòng họ.
// Hộp thoại gắn lại mỗi lần mở nên mỗi lần mở đều tải mới. Lỗi tải lịch sử/quy tắc coi như rỗng.
export default function useGenealogyAuditData(clanId, onAudit) {
  const notifyAudit = useStableCallback(onAudit);

  const loadAudit = useCallback(async () => {
    const result = await auditFamilyTreeAPI(clanId);
    notifyAudit(result);
    return result;
  }, [clanId, notifyAudit]);

  const loadOverrides = useCallback(
    () => listRelationOverridesAPI(clanId).then((result) => result?.overrides || [], () => []),
    [clanId],
  );

  const loadPolicy = useCallback(
    () => getGenealogyPolicyAPI(clanId).then((result) => result?.policy || null, () => null),
    [clanId],
  );

  const audit = useAsyncData(loadAudit);
  const overrides = useAsyncData(loadOverrides, { initialData: [] });
  const policy = useAsyncData(loadPolicy);

  return {
    audit: audit.data,
    loading: audit.loading,
    error: audit.error,
    reloadAudit: audit.reload,
    overrides: overrides.data,
    policy: policy.data,
    setPolicy: policy.setData,
  };
}
